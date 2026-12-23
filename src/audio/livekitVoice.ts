// LiveKit SFU voice client with Web Audio HRTF 3D spatial positioning.
// Automatically routes voice through LiveKit's SFU + built-in TURN relay when configured
// (fixes strict carrier/mobile NAT issues, e.g. Iran <-> Abroad, and scales to large rooms).

import {
  Room,
  RoomEvent,
  Track,
  type LocalAudioTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';

export interface LiveKitSpatialPos {
  x: number;
  y: number;
  z: number;
}

interface RemoteAudioNode {
  stream: MediaStream;
  audioEl: HTMLAudioElement;
  source?: MediaStreamAudioSourceNode;
  panner?: PannerNode;
  gain?: GainNode;
}

export class LiveKitVoiceEngine {
  private room: Room | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private localAnalyserSource: MediaStreamAudioSourceNode | null = null;
  private remotes = new Map<string, RemoteAudioNode>();
  private muted = false;
  private deafened = false;
  private voiceVolume = 1;
  private spatialEnabled = true;
  private maxDistance = 18;
  private connectedChannelId: string | null = null;
  private unlockBound: () => void;

  constructor() {
    this.unlockBound = () => this.unlockAudio();
    window.addEventListener('pointerdown', this.unlockBound, { passive: true });
    window.addEventListener('keydown', this.unlockBound, { passive: true });
  }

  get isConnected(): boolean {
    return Boolean(this.room && this.room.state === 'connected');
  }

  get channelId(): string | null {
    return this.connectedChannelId;
  }

  unlockAudio(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.syncAudioRouting());
    }
    if (this.room) {
      void this.room.startAudio().catch(() => {});
    }
    for (const node of this.remotes.values()) {
      if (node.audioEl.paused) {
        void node.audioEl.play().catch(() => {});
      }
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.ctx.onstatechange = () => this.syncAudioRouting();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.syncAudioRouting());
    }
    return this.ctx;
  }

  private syncAudioRouting(): void {
    const webAudioActive = Boolean(this.ctx && this.ctx.state === 'running');
    const clampedVol = Math.max(0, Math.min(1.5, this.voiceVolume));
    for (const node of this.remotes.values()) {
      if (node.gain) {
        node.gain.gain.value = this.deafened ? 0 : webAudioActive ? 1.35 * clampedVol : 0;
      }
      node.audioEl.muted = this.deafened || (webAudioActive && Boolean(node.source));
      node.audioEl.volume = Math.min(1, clampedVol);
    }
  }

  setVoiceVolume(volume: number): void {
    this.voiceVolume = Math.max(0, Math.min(1.5, volume));
    this.syncAudioRouting();
  }

  private attachRemoteAudio(participantId: string, track: RemoteTrack): void {
    const mediaTrack = track.mediaStreamTrack;
    if (!mediaTrack) return;
    this.detachRemoteAudio(participantId);

    const stream = new MediaStream([mediaTrack]);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.style.display = 'none';
    audioEl.srcObject = stream;
    document.body.appendChild(audioEl);
    void audioEl.play().catch(() => {});

    const entry: RemoteAudioNode = { stream, audioEl };
    try {
      const ctx = this.ensureContext();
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
      // Fallback to direct <audio> element
    }
    this.remotes.set(participantId, entry);
    this.syncAudioRouting();
  }

  private detachRemoteAudio(participantId: string): void {
    const entry = this.remotes.get(participantId);
    if (!entry) return;
    try {
      entry.source?.disconnect();
      entry.panner?.disconnect();
      entry.gain?.disconnect();
      entry.audioEl.pause();
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    } catch {
      // ignore
    }
    this.remotes.delete(participantId);
  }

  private wireLocalAnalyser(): void {
    const pub = this.room?.localParticipant.getTrackPublication(Track.Source.Microphone);
    const localTrack = pub?.track as LocalAudioTrack | undefined;
    const mediaTrack = localTrack?.mediaStreamTrack;
    if (!mediaTrack) return;
    try {
      const ctx = this.ensureContext();
      this.localAnalyserSource?.disconnect();
      const stream = new MediaStream([mediaTrack]);
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.localAnalyserSource = src;
      this.analyser = analyser;
    } catch {
      // ignore
    }
  }

  async connect(channelId: string, url: string, token: string, muted: boolean): Promise<boolean> {
    await this.disconnect();
    this.muted = muted;

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, _pub: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio) {
          this.attachRemoteAudio(participant.identity, track);
        }
      }
    );

    room.on(
      RoomEvent.TrackUnsubscribed,
      (track: RemoteTrack, _pub: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio) {
          this.detachRemoteAudio(participant.identity);
        }
      }
    );

    room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
      this.detachRemoteAudio(participant.identity);
    });

    room.on(RoomEvent.LocalTrackPublished, () => {
      this.wireLocalAnalyser();
    });

    try {
      await room.connect(url, token);
      this.room = room;
      this.connectedChannelId = channelId;
      void room.startAudio().catch(() => {});

      // Attach any already-subscribed remote audio tracks
      for (const participant of room.remoteParticipants.values()) {
        for (const pub of participant.trackPublications.values()) {
          if (pub.isSubscribed && pub.track && pub.track.kind === Track.Kind.Audio) {
            this.attachRemoteAudio(participant.identity, pub.track as RemoteTrack);
          }
        }
      }

      // Enable microphone respecting initial mute state
      if (!muted) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          this.wireLocalAnalyser();
        } catch {
          // User denied mic or no mic device — stay receive-only cleanly
        }
      }
      return true;
    } catch {
      try {
        await room.disconnect();
      } catch {
        // ignore
      }
      return false;
    }
  }

  async enableMicrophone(): Promise<boolean> {
    if (!this.room) return false;
    try {
      this.ensureContext();
      await this.room.localParticipant.setMicrophoneEnabled(true);
      this.muted = false;
      this.wireLocalAnalyser();
      return true;
    } catch {
      return false;
    }
  }

  async setMuted(muted: boolean): Promise<void> {
    this.muted = muted;
    if (!this.room) return;
    try {
      await this.room.localParticipant.setMicrophoneEnabled(!muted);
      if (!muted) this.wireLocalAnalyser();
    } catch {
      // ignore
    }
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    this.syncAudioRouting();
  }

  setSpatialMode(enabled: boolean, maxDistance: number): void {
    this.spatialEnabled = enabled;
    this.maxDistance = Math.max(12, maxDistance);
    for (const node of this.remotes.values()) {
      if (node.panner) {
        node.panner.refDistance = 4.5;
        node.panner.maxDistance = this.maxDistance * 2.5;
        node.panner.rolloffFactor = enabled ? 0.65 : 0;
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

  updatePeerPosition(userId: string, pos: LiveKitSpatialPos): void {
    const node = this.remotes.get(userId);
    if (!node?.panner) return;
    if (node.panner.positionX) {
      node.panner.positionX.value = this.spatialEnabled ? pos.x : 0;
      node.panner.positionY.value = this.spatialEnabled ? pos.y : 0;
      node.panner.positionZ.value = this.spatialEnabled ? pos.z : 0;
    }
  }

  async disconnect(): Promise<void> {
    for (const id of Array.from(this.remotes.keys())) {
      this.detachRemoteAudio(id);
    }
    this.localAnalyserSource?.disconnect();
    this.localAnalyserSource = null;
    this.analyser = null;
    this.connectedChannelId = null;
    if (this.room) {
      const r = this.room;
      this.room = null;
      try {
        await r.disconnect();
      } catch {
        // ignore
      }
    }
  }

  destroy(): void {
    window.removeEventListener('pointerdown', this.unlockBound);
    window.removeEventListener('keydown', this.unlockBound);
    void this.disconnect();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
