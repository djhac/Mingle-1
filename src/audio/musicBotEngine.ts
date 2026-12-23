// Multi-instrument Web Audio API music player engine for Mingle Music Bot.
// Supports 8 distinct synthesized playlists (zero external blocking, Iran-accessible)
// plus direct .mp3/.ogg/.wav URL playback with unified volume and instant stop.

import type { MusicState, MusicTrack } from '../types.ts';

interface PresetDef {
  bpm: number;
  chords: number[][]; // 4 chords in Hz
  bass: number[]; // 4 bass notes in Hz
  arpPattern: number[]; // chord tone indices across 8 eighth notes
  wave: OscillatorType;
  leadWave: OscillatorType;
  filterHz: number;
  hasDrums: boolean;
  hasVinyl: boolean;
  softHarp?: boolean;
}

const PRESETS: Record<string, PresetDef> = {
  lofi: {
    bpm: 78,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    bass: [110.0, 87.31, 98.0, 82.41],
    arpPattern: [0, 2, 1, 3, 2, 0, 3, 1],
    wave: 'triangle',
    leadWave: 'sine',
    filterHz: 1250,
    hasDrums: true,
    hasVinyl: true,
  },
  rain: {
    bpm: 70,
    chords: [
      [261.63, 311.13, 392.0, 466.16], // Cm7
      [207.65, 261.63, 311.13, 392.0], // Abmaj7
      [233.08, 293.66, 349.23, 415.3], // Bb7
      [196.0, 233.08, 293.66, 349.23], // Gm7
    ],
    bass: [130.81, 103.83, 116.54, 98.0],
    arpPattern: [0, 3, 2, 1, 3, 2, 0, 2],
    wave: 'sine',
    leadWave: 'triangle',
    filterHz: 1050,
    hasDrums: true,
    hasVinyl: true,
  },
  synthwave: {
    bpm: 112,
    chords: [
      [220.0, 261.63, 329.63, 440.0], // Am
      [174.61, 220.0, 261.63, 349.23], // F
      [130.81, 196.0, 261.63, 329.63], // C
      [196.0, 246.94, 293.66, 392.0], // G
    ],
    bass: [55.0, 43.65, 65.41, 49.0],
    arpPattern: [0, 1, 2, 3, 2, 1, 2, 3],
    wave: 'sawtooth',
    leadWave: 'square',
    filterHz: 1750,
    hasDrums: true,
    hasVinyl: false,
  },
  piano: {
    bpm: 64,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    arpPattern: [0, 1, 2, 3, 2, 3, 1, 2],
    wave: 'triangle',
    leadWave: 'sine',
    filterHz: 2200,
    hasDrums: false,
    hasVinyl: false,
    softHarp: true,
  },
  acoustic: {
    bpm: 84,
    chords: [
      [146.83, 220.0, 293.66, 329.63], // Dm(add9)
      [116.54, 174.61, 220.0, 293.66], // Bbmaj7
      [98.0, 146.83, 220.0, 233.08], // Gm9
      [110.0, 164.81, 220.0, 261.63], // Am7
    ],
    bass: [73.42, 58.27, 49.0, 55.0],
    arpPattern: [0, 1, 2, 3, 1, 2, 3, 1],
    wave: 'triangle',
    leadWave: 'sawtooth',
    filterHz: 1900,
    hasDrums: false,
    hasVinyl: false,
  },
  jazz: {
    bpm: 92,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 349.23, 440.0], // G9
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    bass: [73.42, 98.0, 65.41, 55.0],
    arpPattern: [0, 2, 3, 1, 2, 3, 0, 2],
    wave: 'sine',
    leadWave: 'triangle',
    filterHz: 1500,
    hasDrums: true,
    hasVinyl: true,
  },
  wedding: {
    bpm: 68,
    chords: [
      [261.63, 329.63, 392.0, 523.25], // C
      [196.0, 246.94, 293.66, 392.0], // G
      [220.0, 261.63, 329.63, 440.0], // Am
      [174.61, 220.0, 261.63, 349.23], // F
    ],
    bass: [130.81, 98.0, 110.0, 87.31],
    arpPattern: [0, 1, 2, 3, 2, 1, 3, 2],
    wave: 'sine',
    leadWave: 'sine',
    filterHz: 2800,
    hasDrums: false,
    hasVinyl: false,
    softHarp: true,
  },
  sunset: {
    bpm: 106,
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G
      [220.0, 261.63, 329.63, 392.0], // Am7
      [164.81, 196.0, 246.94, 329.63], // Em7
    ],
    bass: [87.31, 98.0, 110.0, 82.41],
    arpPattern: [0, 2, 3, 2, 1, 3, 2, 0],
    wave: 'triangle',
    leadWave: 'sine',
    filterHz: 2100,
    hasDrums: true,
    hasVinyl: false,
  },
};

export class MusicBotEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private sessionGain: GainNode | null = null;
  private activeNodes: AudioScheduledSourceNode[] = [];
  private timer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private audioEl: HTMLAudioElement | null = null;

  private activeKey: string | null = null;
  private currentVolume = 0.45;
  private isPlaying = false;
  private barIndex = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1500;
      filter.Q.value = 0.6;

      const master = this.ctx.createGain();
      master.gain.value = this.currentVolume * 0.45;

      filter.connect(master);
      master.connect(this.ctx.destination);
      this.filter = filter;
      this.masterGain = master;

      // Pre-build a 1.5s soft white noise buffer for snare/hi-hat/vinyl texture
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 1.5), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.currentVolume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped * 0.45, this.ctx.currentTime, 0.04);
    }
    if (this.audioEl) {
      this.audioEl.volume = clamped;
    }
  }

  syncState(state: MusicState | null, deafened: boolean): void {
    const effectiveVol = deafened ? 0 : (state?.volume ?? 0.45);
    this.setVolume(effectiveVol);

    if (!state || !state.isPlaying || state.isPaused || !state.currentTrack) {
      this.stop();
      return;
    }

    const track = state.currentTrack;
    const key = `${track.kind}:${track.id}:${track.url ?? ''}:${state.startedAt ?? 0}`;
    if (this.isPlaying && this.activeKey === key) {
      return;
    }

    this.stop();
    this.activeKey = key;
    this.isPlaying = true;

    if (track.kind === 'url' && track.url) {
      this.startUrlTrack(track, state.startedAt, effectiveVol);
    } else {
      this.startSynthTrack(track.preset ?? 'lofi');
    }
  }

  private startUrlTrack(track: MusicTrack, startedAt: number | null, volume: number): void {
    if (!track.url) return;
    const el = new Audio(track.url);
    el.crossOrigin = 'anonymous';
    el.volume = Math.max(0, Math.min(1, volume));
    el.loop = false;
    if (startedAt) {
      const elapsedSec = Math.max(0, (Date.now() - startedAt) / 1000);
      el.addEventListener(
        'loadedmetadata',
        () => {
          if (el.duration && elapsedSec < el.duration - 1) {
            el.currentTime = elapsedSec;
          }
        },
        { once: true }
      );
    }
    this.audioEl = el;
    void el.play().catch(() => {
      // Browser autoplay restriction or unreachable URL; silently fall back
    });
  }

  private trackNode(node: AudioScheduledSourceNode): void {
    this.activeNodes.push(node);
    node.onended = () => {
      const idx = this.activeNodes.indexOf(node);
      if (idx !== -1) this.activeNodes.splice(idx, 1);
    };
  }

  private startSynthTrack(presetName: string): void {
    const preset = PRESETS[presetName] ?? PRESETS.lofi;
    const ctx = this.ensureContext();
    if (!this.filter) return;

    this.filter.frequency.setTargetAtTime(preset.filterHz, ctx.currentTime, 0.15);

    const sessionGain = ctx.createGain();
    sessionGain.gain.setValueAtTime(0.001, ctx.currentTime);
    sessionGain.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.12);
    sessionGain.connect(this.filter);
    this.sessionGain = sessionGain;

    const beatSec = 60 / preset.bpm;
    const barSec = beatSec * 4;
    this.barIndex = 0;

    // Gentle vinyl/rain bed on chill tracks
    if (preset.hasVinyl && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = presetName === 'rain' ? 950 : 2400;
      bp.Q.value = presetName === 'rain' ? 0.5 : 1.4;
      const ng = ctx.createGain();
      ng.gain.value = presetName === 'rain' ? 0.06 : 0.025;
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(sessionGain);
      noise.start(ctx.currentTime + 0.02);
      this.trackNode(noise);
    }

    const scheduleBar = (t0: number, barNum: number) => {
      if (!this.isPlaying || !this.sessionGain || !this.ctx) return;
      const dest = this.sessionGain;
      const cIdx = barNum % preset.chords.length;
      const chord = preset.chords[cIdx];
      const bassFreq = preset.bass[cIdx];

      // 1. Warm chord pad
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        osc.type = preset.wave;
        osc.frequency.setValueAtTime(freq, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(preset.wave === 'sawtooth' ? 0.055 : 0.085, t0 + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + barSec * 0.98);
        osc.connect(g);
        g.connect(dest);
        osc.start(t0);
        osc.stop(t0 + barSec + 0.05);
        this.trackNode(osc);
      }

      // 2. Bass note
      const bassOsc = ctx.createOscillator();
      bassOsc.type = preset.wave === 'sawtooth' ? 'sawtooth' : 'sine';
      bassOsc.frequency.setValueAtTime(bassFreq, t0);
      const bassGain = ctx.createGain();
      bassGain.gain.setValueAtTime(0.0001, t0);
      bassGain.gain.linearRampToValueAtTime(0.24, t0 + 0.04);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, t0 + barSec * 0.92);
      bassOsc.connect(bassGain);
      bassGain.connect(dest);
      bassOsc.start(t0);
      bassOsc.stop(t0 + barSec + 0.04);
      this.trackNode(bassOsc);

      // 3. Melodic arpeggio / harp / keys
      const stepSec = beatSec / 2;
      preset.arpPattern.forEach((toneIdx, step) => {
        const noteTime = t0 + step * stepSec;
        const octaveMult = preset.softHarp && step % 3 === 0 ? 2 : 1;
        const freq = chord[toneIdx % chord.length] * octaveMult;
        const osc = ctx.createOscillator();
        osc.type = preset.leadWave;
        osc.frequency.setValueAtTime(freq, noteTime);
        const g = ctx.createGain();
        const peak = preset.leadWave === 'square' ? 0.05 : preset.softHarp ? 0.14 : 0.1;
        g.gain.setValueAtTime(0.0001, noteTime);
        g.gain.linearRampToValueAtTime(peak, noteTime + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, noteTime + stepSec * (preset.softHarp ? 2.4 : 1.4));
        osc.connect(g);
        g.connect(dest);
        osc.start(noteTime);
        osc.stop(noteTime + stepSec * 2.5 + 0.05);
        this.trackNode(osc);
      });

      // 4. Gentle drums (kick on 1 & 3, brushed snare on 2 & 4, hats on 8ths)
      if (preset.hasDrums) {
        for (const kickBeat of [0, 2]) {
          const kt = t0 + kickBeat * beatSec;
          const kOsc = ctx.createOscillator();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(125, kt);
          kOsc.frequency.exponentialRampToValueAtTime(38, kt + 0.12);
          const kGain = ctx.createGain();
          kGain.gain.setValueAtTime(0.0001, kt);
          kGain.gain.linearRampToValueAtTime(0.32, kt + 0.008);
          kGain.gain.exponentialRampToValueAtTime(0.0001, kt + 0.18);
          kOsc.connect(kGain);
          kGain.connect(dest);
          kOsc.start(kt);
          kOsc.stop(kt + 0.22);
          this.trackNode(kOsc);
        }

        if (this.noiseBuffer) {
          for (const snareBeat of [1, 3]) {
            const st = t0 + snareBeat * beatSec;
            const sn = ctx.createBufferSource();
            sn.buffer = this.noiseBuffer;
            const hp = ctx.createBiquadFilter();
            hp.type = 'bandpass';
            hp.frequency.value = 1800;
            hp.Q.value = 0.8;
            const sg = ctx.createGain();
            sg.gain.setValueAtTime(0.09, st);
            sg.gain.exponentialRampToValueAtTime(0.0001, st + 0.11);
            sn.connect(hp);
            hp.connect(sg);
            sg.connect(dest);
            sn.start(st);
            sn.stop(st + 0.14);
            this.trackNode(sn);
          }

          for (let h = 0; h < 8; h++) {
            const ht = t0 + h * stepSec;
            const hat = ctx.createBufferSource();
            hat.buffer = this.noiseBuffer;
            const hp = ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = 6500;
            const hg = ctx.createGain();
            hg.gain.setValueAtTime(h % 2 === 0 ? 0.032 : 0.018, ht);
            hg.gain.exponentialRampToValueAtTime(0.0001, ht + 0.045);
            hat.connect(hp);
            hp.connect(hg);
            hg.connect(dest);
            hat.start(ht);
            hat.stop(ht + 0.06);
            this.trackNode(hat);
          }
        }
      }
    };

    let nextBarTime = ctx.currentTime + 0.05;
    scheduleBar(nextBarTime, this.barIndex++);
    nextBarTime += barSec;

    this.timer = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx) return;
      if (this.ctx.currentTime + 0.6 >= nextBarTime) {
        scheduleBar(nextBarTime, this.barIndex++);
        nextBarTime += barSec;
      }
    }, 180);
  }

  stop(): void {
    this.isPlaying = false;
    this.activeKey = null;

    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {
        // Ignore
      }
      this.audioEl = null;
    }

    const oldGain = this.sessionGain;
    this.sessionGain = null;
    const nodes = this.activeNodes.splice(0, this.activeNodes.length);

    if (oldGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.045);
      } catch {
        // Context closed
      }
      window.setTimeout(() => {
        for (const n of nodes) {
          try {
            n.stop();
            n.disconnect();
          } catch {
            // Already stopped
          }
        }
        try {
          oldGain.disconnect();
        } catch {
          // Ignore
        }
      }, 65);
    } else {
      for (const n of nodes) {
        try {
          n.stop();
          n.disconnect();
        } catch {
          // Already stopped
        }
      }
    }
  }

  destroy(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.filter = null;
      this.noiseBuffer = null;
    }
  }
}
