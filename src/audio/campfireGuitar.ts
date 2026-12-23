// Warm, intimate acoustic guitar / ronroco fingerpicking engine inspired by brooding post-apocalyptic campfire themes.
// Synthesizes an original 8-bar E-minor atmospheric tribute progression purely with Web Audio API (no external dependencies)
// and also supports loading any user-supplied local audio file (MP3/WAV/OGG) or direct audio URL so users can play their own track.

const NOTE = {
  E2: 82.41,
  F2: 87.31,
  Fs2: 92.5,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
};

// Spacious 8-bar brooding acoustic / ronroco tribute in E minor (original composition — evocative campfire dusk mood)
const PATTERN: [number, number, number, number][] = [
  // [beatOffset, freq, durationBeats, velocity]
  // Bar 1: Em drone + aching upper pedal
  [0.0, NOTE.E2, 4.0, 0.96],
  [0.0, NOTE.E3, 2.8, 0.72],
  [0.75, NOTE.B3, 2.2, 0.62],
  [1.5, NOTE.G4, 2.4, 0.78],
  [2.25, NOTE.E3, 1.8, 0.56],
  [3.0, NOTE.Fs4, 1.8, 0.7],
  [3.5, NOTE.B3, 1.4, 0.5],

  // Bar 2: Em(add9) sparse answer
  [4.0, NOTE.E2, 4.0, 0.92],
  [4.5, NOTE.B3, 2.4, 0.58],
  [5.25, NOTE.E4, 2.2, 0.76],
  [6.0, NOTE.D4, 2.0, 0.68],
  [6.75, NOTE.B3, 1.8, 0.55],
  [7.5, NOTE.G3, 1.6, 0.5],

  // Bar 3: Cmaj7 (#11 shimmer)
  [8.0, NOTE.C3, 4.0, 0.94],
  [8.5, NOTE.G3, 2.4, 0.6],
  [9.25, NOTE.E4, 2.4, 0.78],
  [10.0, NOTE.B4, 2.2, 0.74],
  [10.75, NOTE.G4, 1.8, 0.62],
  [11.5, NOTE.E4, 1.4, 0.54],

  // Bar 4: Cmaj7 settling down
  [12.0, NOTE.C3, 3.8, 0.9],
  [12.5, NOTE.G3, 2.2, 0.58],
  [13.25, NOTE.Fs4, 2.0, 0.72],
  [14.0, NOTE.E4, 2.6, 0.8],
  [15.0, NOTE.B3, 1.8, 0.55],

  // Bar 5: Am(add9) mournful swell
  [16.0, NOTE.A2, 4.0, 0.95],
  [16.5, NOTE.E3, 2.4, 0.62],
  [17.25, NOTE.C4, 2.0, 0.72],
  [18.0, NOTE.B4, 2.4, 0.82],
  [18.75, NOTE.A4, 2.0, 0.74],
  [19.5, NOTE.E4, 1.5, 0.58],

  // Bar 6: Am -> G/B fragile climb
  [20.0, NOTE.A2, 2.4, 0.88],
  [20.5, NOTE.E3, 1.8, 0.55],
  [21.25, NOTE.G4, 2.2, 0.74],
  [22.0, NOTE.B2, 2.6, 0.86],
  [22.5, NOTE.Fs3, 1.8, 0.58],
  [23.25, NOTE.A4, 2.0, 0.72],

  // Bar 7: B7sus4 tension
  [24.0, NOTE.B2, 4.0, 0.94],
  [24.5, NOTE.Fs3, 2.2, 0.6],
  [25.25, NOTE.E4, 2.2, 0.76],
  [26.0, NOTE.Fs4, 2.4, 0.8],
  [26.75, NOTE.B3, 1.8, 0.56],
  [27.5, NOTE.D4, 1.5, 0.6],

  // Bar 8: Em haunting resolve + harmonic echo
  [28.0, NOTE.E2, 4.2, 0.98],
  [28.5, NOTE.B3, 2.6, 0.62],
  [29.25, NOTE.G4, 2.4, 0.76],
  [30.0, NOTE.E4, 3.0, 0.8],
  [31.0, NOTE.B4, 2.4, 0.52],
];

const TOTAL_BEATS = 32;

function createReverbImpulse(ctx: AudioContext, seconds = 2.4, decay = 2.6): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.45;
    }
  }
  return buffer;
}

export class CampfireGuitarSynth {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private bodyEq: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private loopGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private activeOscs: OscillatorNode[] = [];
  private playing = false;
  private stepSec = 0.68; // Intimate slow ~88 BPM dusk tempo

  // Optional user-supplied custom audio file / direct URL
  private customAudioUrl: string | null = null;
  private customAudioEl: HTMLAudioElement | null = null;

  setCustomAudio(url: string | null): void {
    const clean = url?.trim() || null;
    if (this.customAudioUrl === clean) return;
    const wasPlaying = this.playing;
    this.stop();
    this.customAudioUrl = clean;
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (wasPlaying) {
      this.start();
    }
  }

  getCustomAudioUrl(): string | null {
    return this.customAudioUrl;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();

      const bodyEq = this.ctx.createBiquadFilter();
      bodyEq.type = 'lowpass';
      bodyEq.frequency.value = 2350;
      bodyEq.Q.value = 0.85;

      // Subtle warm wooden body resonance bump around 185 Hz
      const bodyBump = this.ctx.createBiquadFilter();
      bodyBump.type = 'peaking';
      bodyBump.frequency.value = 185;
      bodyBump.Q.value = 1.4;
      bodyBump.gain.value = 3.5;

      const reverb = this.ctx.createConvolver();
      reverb.buffer = createReverbImpulse(this.ctx, 2.5, 2.7);
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.34;

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.86;

      bodyEq.connect(bodyBump);
      bodyBump.connect(dryGain);
      bodyBump.connect(reverb);
      reverb.connect(wetGain);
      dryGain.connect(this.ctx.destination);
      wetGain.connect(this.ctx.destination);

      this.bodyEq = bodyEq;
      this.reverbNode = reverb;

      const sfxGain = this.ctx.createGain();
      sfxGain.gain.value = 0.28;
      sfxGain.connect(bodyEq);
      this.sfxGain = sfxGain;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private pluckString(
    freq: number,
    startTime: number,
    duration: number,
    velocity: number,
    dest: AudioNode,
    trackForStop: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // Fundamental (warm triangle), 2nd harmonic (ronroco/steel shimmer), subtle 3rd harmonic sparkle
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc3.type = 'sine';

    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    osc3.frequency.setValueAtTime(freq * 3, startTime);

    // Subtle pitch settle like a freshly plucked loose steel string
    osc1.frequency.setValueAtTime(freq * 1.004, startTime);
    osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.055);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3900, freq * 7.2), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, freq * 1.25),
      startTime + duration * 0.88
    );

    const gain1 = ctx.createGain();
    const gain2 = ctx.createGain();
    const gain3 = ctx.createGain();

    gain1.gain.setValueAtTime(0.0001, startTime);
    gain1.gain.linearRampToValueAtTime(0.34 * velocity, startTime + 0.012);
    gain1.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    gain2.gain.setValueAtTime(0.0001, startTime);
    gain2.gain.linearRampToValueAtTime(0.075 * velocity, startTime + 0.007);
    gain2.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.52);

    gain3.gain.setValueAtTime(0.0001, startTime);
    gain3.gain.linearRampToValueAtTime(0.045 * velocity, startTime + 0.006);
    gain3.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.28);

    osc1.connect(gain1);
    osc2.connect(gain2);
    osc3.connect(gain3);
    gain1.connect(filter);
    gain2.connect(filter);
    gain3.connect(filter);
    filter.connect(dest);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + duration + 0.08);
    osc2.stop(startTime + duration + 0.08);
    osc3.stop(startTime + duration + 0.08);

    if (trackForStop) {
      this.activeOscs.push(osc1, osc2, osc3);
      const cleanUp = (o: OscillatorNode) => {
        const idx = this.activeOscs.indexOf(o);
        if (idx !== -1) this.activeOscs.splice(idx, 1);
      };
      osc1.onended = () => cleanUp(osc1);
      osc2.onended = () => cleanUp(osc2);
      osc3.onended = () => cleanUp(osc3);
    }
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;

    // Play user's custom guitar track (e.g. local The Last of Us MP3) if configured
    if (this.customAudioUrl) {
      try {
        if (!this.customAudioEl) {
          const audio = new Audio(this.customAudioUrl);
          audio.loop = true;
          audio.volume = 0.65;
          this.customAudioEl = audio;
        }
        this.customAudioEl.currentTime = 0;
        const p = this.customAudioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Fall back silently if autoplay or CORS blocked the custom URL
            if (this.playing) this.startBuiltInSynth();
          });
        }
        return;
      } catch {
        // Fall back to built-in synth
      }
    }

    this.startBuiltInSynth();
  }

  private startBuiltInSynth(): void {
    if (this.timer !== null) return;
    const ctx = this.ensureContext();
    if (!this.bodyEq) return;

    const loopGain = ctx.createGain();
    loopGain.gain.setValueAtTime(0.3, ctx.currentTime);
    loopGain.connect(this.bodyEq);
    this.loopGain = loopGain;

    const loopLenSec = TOTAL_BEATS * this.stepSec;
    const schedulePhrase = (baseTime: number) => {
      if (!this.playing || !this.loopGain) return;
      for (const [beat, freq, dur, vel] of PATTERN) {
        this.pluckString(
          freq,
          baseTime + beat * this.stepSec,
          dur * this.stepSec * 1.35,
          vel,
          this.loopGain,
          true
        );
      }
    };

    schedulePhrase(ctx.currentTime + 0.04);
    let nextStart = ctx.currentTime + 0.04 + loopLenSec;
    this.timer = window.setInterval(() => {
      if (!this.playing || !this.ctx) return;
      if (this.ctx.currentTime + 0.6 >= nextStart) {
        schedulePhrase(nextStart);
        nextStart += loopLenSec;
      }
    }, 220);
  }

  stop(): void {
    this.playing = false;

    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.currentTime = 0;
      } catch {
        // Ignore
      }
    }

    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    const oldGain = this.loopGain;
    this.loopGain = null;
    const oscs = this.activeOscs.splice(0, this.activeOscs.length);

    if (oldGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.045);
      } catch {
        // Ignore if context already closed
      }
      window.setTimeout(() => {
        for (const osc of oscs) {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // Already stopped
          }
        }
        try {
          oldGain.disconnect();
        } catch {
          // Ignore
        }
      }, 60);
    } else {
      for (const osc of oscs) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Already stopped
        }
      }
    }
  }

  playProposalChime(accepted: boolean): void {
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;
    const now = ctx.currentTime + 0.02;
    const chord = accepted ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23];
    chord.forEach((f, i) => {
      this.pluckString(f, now + i * 0.11, accepted ? 1.5 : 0.7, accepted ? 0.85 : 0.5, this.sfxGain!, false);
    });
  }

  playWeddingChime(): void {
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;
    const now = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1046.5, 1567.98];
    notes.forEach((f, i) => {
      this.pluckString(f, now + i * 0.14, 2.0, 0.85, this.sfxGain!, false);
    });
  }

  destroy(): void {
    this.stop();
    if (this.customAudioEl) {
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.bodyEq = null;
      this.reverbNode = null;
      this.sfxGain = null;
    }
  }
}
