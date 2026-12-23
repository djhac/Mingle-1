// Real WebRTC peer-to-peer spatial audio engine using Web Audio HRTF PannerNodes
// Implements WebRTC Perfect Negotiation, ICE candidate queuing, auto-renegotiation on mic attach,
// AudioContext auto-unlock fallback, and non-Google STUN servers so friends in restricted regions connect reliably.

export interface SpatialPeerTransform {
  x: number;
  y: number;
  z: number;
}

export type PeerAudioState = 'new' | 'connecting' | 'connected' | 'failed';

interface PeerEntry {
  remoteUserId: string;
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  settingRemoteAnswerPending: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteStream?: MediaStream;
  source?: MediaStreamAudioSourceNode;
  panner?: PannerNode;
  gain?: GainNode;
  audioEl?: HTMLAudioElement;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: (import.meta.env.VITE_STUN_URL as string) || 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.nextcloud.com:443' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.relay.metered.ca:80' },
];

if (import.meta.env.VITE_TURN_URL) {
  DEFAULT_ICE_SERVERS.push({
    urls: String(import.meta.env.VITE_TURN_URL),
    username: String(import.meta.env.VITE_TURN_USERNAME || ''),
    credential: String(import.meta.env.VITE_TURN_CREDENTIAL || ''),
  });
}

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private localUserId = '';
  private analyser: AnalyserNode | null = null;
  private peers = new Map<string, PeerEntry>();
  private sendSignal: (
    event: 'rtc:offer' | 'rtc:answer' | 'rtc:ice',
    targetUserId: string,
    data: unknown
  ) => void;
  private deafened = false;
  private muted = false;
  private voiceVolume = 1;
  private spatialEnabled = true;
  private maxDistance = 18;
  private ambientGain: GainNode | null = null;
  private ambientStop: (() => void) | null = null;
  private unlockBound: () => void;

  constructor(
    sendSignal: (
      event: 'rtc:offer' | 'rtc:answer' | 'rtc:ice',
      targetUserId: string,
      data: unknown
    ) => void
  ) {
    this.sendSignal = sendSignal;
    this.unlockBound = () => this.unlockAudio();
    window.addEventListener('pointerdown', this.unlockBound, { passive: true });
    window.addEventListener('keydown', this.unlockBound, { passive: true });
  }

  setLocalUserId(userId: string): void {
    this.localUserId = userId;
  }

  unlockAudio(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.syncAudioRouting());
    }
    for (const entry of this.peers.values()) {
      if (entry.audioEl && entry.audioEl.paused && entry.remoteStream) {
        void entry.audioEl.play().catch(() => {});
      }
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.ctx.onstatechange = () => this.syncAudioRouting();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.syncAudioRouting());
    }
    return this.ctx;
  }

  // If AudioContext is running, route peer audio through HRTF PannerNode (keep <audio> muted so no double audio).
  // If browser autoplay policy keeps AudioContext suspended, unmute <audio> so you still hear friends right away.
  private syncAudioRouting(): void {
    const webAudioActive = Boolean(this.ctx && this.ctx.state === 'running');
    const clampedVol = Math.max(0, Math.min(1.5, this.voiceVolume));
    for (const entry of this.peers.values()) {
      if (entry.gain) {
        entry.gain.gain.value = this.deafened ? 0 : webAudioActive ? 1.35 * clampedVol : 0;
      }
      if (entry.audioEl) {
        entry.audioEl.muted = this.deafened || (webAudioActive && Boolean(entry.source));
        entry.audioEl.volume = Math.min(1, clampedVol);
      }
    }
  }

  setVoiceVolume(volume: number): void {
    this.voiceVolume = Math.max(0, Math.min(1.5, volume));
    this.syncAudioRouting();
  }

  private attachLocalTrackToPeer(entry: PeerEntry): void {
    if (!this.localStream) return;
    const track = this.localStream.getAudioTracks()[0];
    if (!track) return;

    const audioTransceiver = entry.pc
      .getTransceivers()
      .find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio');

    if (audioTransceiver) {
      if (audioTransceiver.sender.track !== track) {
        void audioTransceiver.sender.replaceTrack(track).catch(() => {});
      }
      if (audioTransceiver.direction === 'recvonly') {
        audioTransceiver.direction = 'sendrecv';
      } else if (audioTransceiver.direction === 'inactive') {
        audioTransceiver.direction = 'sendonly';
      }
    } else {
      entry.pc.addTrack(track, this.localStream);
    }
  }

  async enableMicrophone(): Promise<boolean> {
    this.ensureContext();
    if (this.localStream) {
      const hasLiveTrack = this.localStream.getAudioTracks().some((t) => t.readyState === 'live');
      if (hasLiveTrack) {
        this.setMuted(this.muted);
        for (const entry of this.peers.values()) {
          this.attachLocalTrackToPeer(entry);
          void this.renegotiate(entry);
        }
        return true;
      }
      this.stopMicrophone();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.localStream = stream;
      const ctx = this.ensureContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.analyser = analyser;
      this.setMuted(this.muted);

      // Attach local audio track to every existing peer and renegotiate cleanly
      for (const entry of this.peers.values()) {
        this.attachLocalTrackToPeer(entry);
        void this.renegotiate(entry);
      }
      return true;
    } catch {
      return false;
    }
  }

  stopMicrophone(): void {
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    this.analyser = null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.localStream) {
      for (const t of this.localStream.getAudioTracks()) {
        t.enabled = !muted;
      }
    }
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    this.syncAudioRouting();
    if (this.ambientGain) {
      this.ambientGain.gain.value = deafened ? 0 : 0.04;
    }
  }

  setSpatialMode(enabled: boolean, maxDistance: number): void {
    this.spatialEnabled = enabled;
    this.maxDistance = Math.max(12, maxDistance);
    for (const entry of this.peers.values()) {
      if (entry.panner) {
        entry.panner.refDistance = 4.5;
        entry.panner.maxDistance = this.maxDistance * 2.5;
        entry.panner.rolloffFactor = enabled ? 0.65 : 0;
      }
    }
  }

  getMicLevel(): number {
    if (this.muted || !this.analyser) return 0;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i];
    return Math.min(1, sum / (data.length * 80));
  }

  updateListener(x: number, y: number, z: number, yaw: number): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (listener.positionX) {
      listener.positionX.value = x;
      listener.positionY.value = y;
      listener.positionZ.value = z;
      listener.forwardX.value = fx;
      listener.forwardY.value = 0;
      listener.forwardZ.value = fz;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }
  }

  updatePeerPosition(userId: string, pos: SpatialPeerTransform): void {
    const entry = this.peers.get(userId);
    if (!entry?.panner) return;
    if (entry.panner.positionX) {
      entry.panner.positionX.value = this.spatialEnabled ? pos.x : 0;
      entry.panner.positionY.value = this.spatialEnabled ? pos.y : 0;
      entry.panner.positionZ.value = this.spatialEnabled ? pos.z : 0;
    }
  }

  playSpatialPing(x = 2.5, z = -1.5): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3.0;
    panner.maxDistance = this.maxDistance * 2;
    panner.positionX.value = x;
    panner.positionY.value = 1.2;
    panner.positionZ.value = z;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  }

  toggleAmbientPad(enabled: boolean): void {
    if (!enabled) {
      this.ambientStop?.();
      this.ambientStop = null;
      this.ambientGain = null;
      return;
    }
    if (this.ambientStop) return;
    const ctx = this.ensureContext();
    const gain = ctx.createGain();
    gain.gain.value = this.deafened ? 0 : 0.04;
    gain.connect(ctx.destination);

    const bufferSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    noise.connect(filter);
    filter.connect(gain);
    noise.start();

    this.ambientGain = gain;
    this.ambientStop = () => {
      try {
        noise.stop();
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // already stopped
      }
    };
  }

  private getOrCreatePeer(remoteUserId: string): PeerEntry {
    const existing = this.peers.get(remoteUserId);
    if (existing && existing.pc.connectionState !== 'closed') return existing;

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    const entry: PeerEntry = {
      remoteUserId,
      pc,
      polite: this.localUserId < remoteUserId,
      makingOffer: false,
      ignoreOffer: false,
      settingRemoteAnswerPending: false,
      pendingIce: [],
    };

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      // Always advertise receive-only audio so we hear peers immediately even before clicking Enable Mic
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        this.sendSignal('rtc:ice', remoteUserId, evt.candidate.toJSON());
      }
    };

    pc.onnegotiationneeded = () => {
      void this.renegotiate(entry);
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // ignore
        }
      }
    };

    pc.ontrack = (evt) => {
      const stream = evt.streams[0] || new MediaStream([evt.track]);
      entry.remoteStream = stream;

      if (!entry.audioEl) {
        const audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.setAttribute('playsinline', 'true');
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);
        entry.audioEl = audioEl;
      }
      entry.audioEl.srcObject = stream;
      void entry.audioEl.play().catch(() => {});

      try {
        const ctx = this.ensureContext();
        entry.source?.disconnect();
        entry.panner?.disconnect();
        entry.gain?.disconnect();

        const source = ctx.createMediaStreamSource(stream);
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 4.5;
        panner.maxDistance = this.maxDistance * 2.5;
        panner.rolloffFactor = this.spatialEnabled ? 0.65 : 0;

        const gain = ctx.createGain();
        gain.gain.value = this.deafened ? 0 : ctx.state === 'running' ? 1.35 : 0;

        source.connect(panner);
        panner.connect(gain);
        gain.connect(ctx.destination);

        entry.source = source;
        entry.panner = panner;
        entry.gain = gain;
      } catch {
        // Fallback to <audio> element directly if Web Audio fails
      }
      this.syncAudioRouting();
    };

    this.peers.set(remoteUserId, entry);
    return entry;
  }

  private async renegotiate(entry: PeerEntry): Promise<void> {
    if (entry.pc.connectionState === 'closed') return;
    if (entry.makingOffer || entry.pc.signalingState !== 'stable') return;
    try {
      entry.makingOffer = true;
      await entry.pc.setLocalDescription();
      if (entry.pc.localDescription) {
        this.sendSignal('rtc:offer', entry.remoteUserId, entry.pc.localDescription);
      }
    } catch {
      // ignore transient negotiation errors
    } finally {
      entry.makingOffer = false;
    }
  }

  async connectToPeer(remoteUserId: string): Promise<void> {
    if (!remoteUserId || remoteUserId === this.localUserId) return;
    const entry = this.getOrCreatePeer(remoteUserId);
    if (this.localStream) {
      this.attachLocalTrackToPeer(entry);
    }
    if (entry.pc.connectionState === 'connected' && entry.remoteStream) return;
    await this.renegotiate(entry);
  }

  private async flushPendingIce(entry: PeerEntry): Promise<void> {
    if (!entry.pc.remoteDescription) return;
    const queued = entry.pendingIce.splice(0, entry.pendingIce.length);
    for (const c of queued) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  async handleSignal(
    event: 'rtc:offer' | 'rtc:answer' | 'rtc:ice',
    fromUserId: string,
    data: unknown
  ): Promise<void> {
    if (!fromUserId || fromUserId === this.localUserId) return;
    const entry = this.getOrCreatePeer(fromUserId);

    try {
      if (event === 'rtc:offer') {
        const desc = new RTCSessionDescription(data as RTCSessionDescriptionInit);
        const readyForOffer =
          !entry.makingOffer &&
          (entry.pc.signalingState === 'stable' || entry.settingRemoteAnswerPending);
        const offerCollision = !readyForOffer;
        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;

        await entry.pc.setRemoteDescription(desc);
        await this.flushPendingIce(entry);
        if (this.localStream) {
          this.attachLocalTrackToPeer(entry);
        }
        await entry.pc.setLocalDescription();
        if (entry.pc.localDescription) {
          this.sendSignal('rtc:answer', fromUserId, entry.pc.localDescription);
        }
      } else if (event === 'rtc:answer') {
        const desc = new RTCSessionDescription(data as RTCSessionDescriptionInit);
        if (entry.pc.signalingState !== 'have-local-offer') return;
        entry.settingRemoteAnswerPending = true;
        try {
          await entry.pc.setRemoteDescription(desc);
          await this.flushPendingIce(entry);
        } finally {
          entry.settingRemoteAnswerPending = false;
        }
      } else if (event === 'rtc:ice' && data) {
        const candidate = data as RTCIceCandidateInit;
        if (!entry.pc.remoteDescription) {
          entry.pendingIce.push(candidate);
          return;
        }
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          if (!entry.ignoreOffer) {
            // ignore stale ICE candidate
          }
        }
      }
    } catch {
      // swallow signaling races cleanly
    }
  }

  disconnectPeer(remoteUserId: string): void {
    const entry = this.peers.get(remoteUserId);
    if (!entry) return;
    try {
      entry.source?.disconnect();
      entry.panner?.disconnect();
      entry.gain?.disconnect();
      if (entry.audioEl) {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      }
      entry.pc.close();
    } catch {
      // ignore close errors
    }
    this.peers.delete(remoteUserId);
  }

  disconnectAllPeers(): void {
    for (const id of Array.from(this.peers.keys())) {
      this.disconnectPeer(id);
    }
  }

  destroy(): void {
    window.removeEventListener('pointerdown', this.unlockBound);
    window.removeEventListener('keydown', this.unlockBound);
    this.disconnectAllPeers();
    this.stopMicrophone();
    this.toggleAmbientPad(false);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
