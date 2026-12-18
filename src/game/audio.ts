/**
 * Procedural Web Audio synthesizer for Frostline.
 * Cozy, playful winter foley: gentle diesel purr, crisp snow crunch,
 * drift swoosh, marimba combo chimes, sleigh-bell fanfare, and silly bonks.
 */

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class FrostlineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private snowNoiseSrc: AudioBufferSourceNode | null = null;
  private snowFilter: BiquadFilterNode | null = null;
  private snowGain: GainNode | null = null;

  private driftNoiseSrc: AudioBufferSourceNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private lastComboStep = 0;
  private lastTickTime = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create reusable 2-second pink-ish noise buffer for snow, wind, and drift
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.25) * 1.4));
      }
      this.noiseBuffer = buffer;

      // Continuous cozy engine purr
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      engineFilter.Q.value = 1.6;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      osc.connect(engineFilter);

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.value = 26;
      subOsc.connect(engineFilter);

      engineFilter.connect(engineGain);
      engineGain.connect(master);
      osc.start();
      subOsc.start();

      this.engineOsc = osc;
      this.engineSubOsc = subOsc;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Continuous snow scraping/crunching loop
      const snowSrc = ctx.createBufferSource();
      snowSrc.buffer = buffer;
      snowSrc.loop = true;

      const snowFilter = ctx.createBiquadFilter();
      snowFilter.type = 'bandpass';
      snowFilter.frequency.value = 1150;
      snowFilter.Q.value = 0.85;

      const snowGain = ctx.createGain();
      snowGain.gain.value = 0;

      snowSrc.connect(snowFilter);
      snowFilter.connect(snowGain);
      snowGain.connect(master);
      snowSrc.start();

      this.snowNoiseSrc = snowSrc;
      this.snowFilter = snowFilter;
      this.snowGain = snowGain;

      // Continuous drift powder swoosh
      const driftSrc = ctx.createBufferSource();
      driftSrc.buffer = buffer;
      driftSrc.loop = true;

      const driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 620;
      driftFilter.Q.value = 1.8;

      const driftGain = ctx.createGain();
      driftGain.gain.value = 0;

      driftSrc.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(master);
      driftSrc.start();

      this.driftNoiseSrc = driftSrc;
      this.driftFilter = driftFilter;
      this.driftGain = driftGain;

      // Gentle alpine breeze bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 340;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.032;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windGain = windGain;

      this.initialized = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public updateContinuous(params: {
    active: boolean;
    speedRatio: number; // 0..1.3
    snowIntensity: number; // 0..1
    driftIntensity: number; // 0..1
    boosting: boolean;
    squall: boolean;
  }): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.snowGain?.gain.setTargetAtTime(0, now, 0.06);
      this.driftGain?.gain.setTargetAtTime(0, now, 0.06);
      this.windGain?.gain.setTargetAtTime(params.squall ? 0.06 : 0.025, now, 0.2);
      return;
    }

    const sp = Math.max(0, Math.min(1.4, params.speedRatio));
    const baseFreq = 46 + sp * 58 + (params.boosting ? 26 : 0);
    this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.engineFilter?.frequency.setTargetAtTime(160 + sp * 320 + (params.boosting ? 240 : 0), now, 0.06);
    this.engineGain?.gain.setTargetAtTime(0.038 + sp * 0.048 + (params.boosting ? 0.03 : 0), now, 0.08);

    const snow = Math.max(0, Math.min(1, params.snowIntensity));
    this.snowFilter?.frequency.setTargetAtTime(900 + snow * 950 + sp * 450, now, 0.05);
    this.snowGain?.gain.setTargetAtTime(snow * 0.145, now, 0.04);

    const drift = Math.max(0, Math.min(1, params.driftIntensity));
    this.driftFilter?.frequency.setTargetAtTime(480 + drift * 780, now, 0.05);
    this.driftGain?.gain.setTargetAtTime(drift * 0.11, now, 0.05);

    this.windGain?.gain.setTargetAtTime(params.squall ? 0.085 : 0.032, now, 0.25);
  }

  public playCoinTick(combo: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTickTime < 0.07) return;
    this.lastTickTime = now;

    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, combo - 1));
    const freq = PENTATONIC[idx] * (0.98 + Math.random() * 0.04);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.07);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playComboStep(combo: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    if (combo <= this.lastComboStep) return;
    this.lastComboStep = combo;

    const now = this.ctx.currentTime;
    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, combo - 1));
    const base = PENTATONIC[idx];

    this.playBellNote(base, now, 0.11, 0.26);
    this.playBellNote(base * 1.5, now + 0.045, 0.06, 0.22);
  }

  public resetComboStep(): void {
    this.lastComboStep = 0;
  }

  public playComboBank(combo: number): void {
    this.lastComboStep = 0;
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = combo >= 5
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
      : [440, 554.37, 659.25, 880];

    notes.forEach((n, i) => {
      this.playBellNote(n, now + i * 0.055, 0.11, 0.34);
    });
  }

  public playDrivewayClear(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Cheerful alpine sleigh-bell + glockenspiel chord
    const chord = [587.33, 739.99, 880.0, 1174.66];
    chord.forEach((freq, i) => {
      this.playBellNote(freq, now + i * 0.06, 0.13, 0.45);
    });
    this.playJingle(now + 0.02);
  }

  public playPickup(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playBellNote(783.99, now, 0.12, 0.2);
    this.playBellNote(1174.66, now + 0.055, 0.12, 0.26);
    this.playBellNote(1567.98, now + 0.11, 0.08, 0.32);
  }

  public playBonk(heavy = false): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Playful muffled thwump + springy boing
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = heavy ? 135 : 190;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 62 : 95, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 115 : 165, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);

    if (!heavy) {
      this.playJingle(now + 0.04);
    }
  }

  public playBoostStart(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playUpgradeBuy(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp wrench clink + happy cash chime
    this.playBellNote(659.25, now, 0.13, 0.2);
    this.playBellNote(987.77, now + 0.07, 0.14, 0.28);
    this.playBellNote(1318.51, now + 0.14, 0.12, 0.42);
    this.playJingle(now + 0.06);
  }

  public playUiClick(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playBellNote(520, now, 0.06, 0.07);
  }

  public playVictoryFanfare(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
    const times = [0, 0.09, 0.18, 0.28, 0.40, 0.49, 0.62];
    melody.forEach((f, i) => {
      this.playBellNote(f, now + times[i], 0.14, i === melody.length - 1 ? 0.7 : 0.32);
    });
    this.playJingle(now + 0.28);
    this.playJingle(now + 0.62);
  }

  public playShiftEnd(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 440, 392, 329.63].forEach((f, i) => {
      this.playBellNote(f, now + i * 0.12, 0.12, 0.36);
    });
  }

  public playHorn(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 493.88].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
      gain.gain.setValueAtTime(0.05, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  private playBellNote(freq: number, start: number, volume: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const over = this.ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.setValueAtTime(freq * 2.0, start);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.001, start);
    overGain.gain.linearRampToValueAtTime(volume * 0.24, start + 0.005);
    overGain.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.45);

    osc.connect(gain);
    over.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(start);
    over.start(start);
    osc.stop(start + duration + 0.02);
    over.stop(start + duration * 0.5 + 0.02);
  }

  private playJingle(start: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4600;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(start);
    src.stop(start + 0.16);
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.snowNoiseSrc?.stop();
      this.driftNoiseSrc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
