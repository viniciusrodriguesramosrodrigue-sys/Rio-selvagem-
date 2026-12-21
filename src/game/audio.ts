export class AmazonAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private dragGain: GainNode | null = null;
  private dragOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private soundVolume = 0.75;
  private waterVolume = 0.55;
  private lastReelClick = 0;
  private nextBirdAt = 0;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.soundVolume;
      this.masterGain.connect(this.ctx.destination);

      // Build reusable noise buffer (2s)
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + white * 0.08;
        data[i] = b0 * 1.9 + white * 0.1;
      }

      // Ambient river flow loop
      const waterSrc = this.ctx.createBufferSource();
      waterSrc.buffer = this.noiseBuffer;
      waterSrc.loop = true;
      const waterFilter = this.ctx.createBiquadFilter();
      waterFilter.type = 'lowpass';
      waterFilter.frequency.value = 540;
      waterFilter.Q.value = 0.7;
      this.waterGain = this.ctx.createGain();
      this.waterGain.gain.value = this.waterVolume * 0.18;
      waterSrc.connect(waterFilter);
      waterFilter.connect(this.waterGain);
      this.waterGain.connect(this.ctx.destination);
      waterSrc.start();

      // Continuous drag screamer oscillator (Fishing Planet style)
      this.dragOsc = this.ctx.createOscillator();
      this.dragOsc.type = 'sawtooth';
      this.dragOsc.frequency.value = 620;
      const dragFilter = this.ctx.createBiquadFilter();
      dragFilter.type = 'bandpass';
      dragFilter.frequency.value = 1400;
      dragFilter.Q.value = 3.5;
      this.dragGain = this.ctx.createGain();
      this.dragGain.gain.value = 0;
      this.dragOsc.connect(dragFilter);
      dragFilter.connect(this.dragGain);
      this.dragGain.connect(this.masterGain);
      this.dragOsc.start();

      // Continuous outboard motor hum
      this.motorOsc = this.ctx.createOscillator();
      this.motorOsc.type = 'sawtooth';
      this.motorOsc.frequency.value = 56;
      const motorFilter = this.ctx.createBiquadFilter();
      motorFilter.type = 'lowpass';
      motorFilter.frequency.value = 260;
      this.motorGain = this.ctx.createGain();
      this.motorGain.gain.value = 0;
      this.motorOsc.connect(motorFilter);
      motorFilter.connect(this.motorGain);
      this.motorGain.connect(this.masterGain);
      this.motorOsc.start();

      this.nextBirdAt = this.ctx.currentTime + 4 + Math.random() * 6;
      this.unlocked = true;
    } catch {
      // Ignore if audio unavailable
    }
  }

  setVolumes(soundVol: number, waterVol: number): void {
    this.soundVolume = Math.max(0, Math.min(1, soundVol));
    this.waterVolume = Math.max(0, Math.min(1, waterVol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.soundVolume, this.ctx.currentTime, 0.05);
    }
    if (this.waterGain && this.ctx) {
      this.waterGain.gain.setTargetAtTime(this.waterVolume * 0.18, this.ctx.currentTime, 0.08);
    }
  }

  tickAmbient(nowSec: number): void {
    if (!this.ctx || !this.masterGain || this.waterVolume < 0.05) return;
    if (this.ctx.currentTime >= this.nextBirdAt) {
      this.playJungleBird();
      this.nextBirdAt = this.ctx.currentTime + 6 + Math.random() * 11 + (nowSec * 0);
    }
  }

  updateDragSound(intensity: number): void {
    if (!this.ctx || !this.dragGain || !this.dragOsc) return;
    const clamped = Math.max(0, Math.min(1, intensity));
    this.dragGain.gain.setTargetAtTime(clamped * 0.09, this.ctx.currentTime, 0.03);
    const freq = 520 + clamped * 440 + Math.sin(this.ctx.currentTime * 42) * 35;
    this.dragOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.02);
  }

  updateBoatMotor(throttle: number, isVoadeira: boolean): void {
    if (!this.ctx || !this.motorGain || !this.motorOsc) return;
    if (!isVoadeira) {
      this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const t = Math.max(0, Math.min(1, Math.abs(throttle)));
    this.motorGain.gain.setTargetAtTime(0.035 + t * 0.09, this.ctx.currentTime, 0.08);
    this.motorOsc.frequency.setTargetAtTime(52 + t * 88, this.ctx.currentTime, 0.06);
  }

  playReelClick(tension: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const interval = Math.max(0.045, 0.13 - tension * 0.06);
    if (now - this.lastReelClick < interval) return;
    this.lastReelClick = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(780 + tension * 520, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.022);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playCastWhoosh(power: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(350, now);
    filter.frequency.exponentialRampToValueAtTime(1600 + power * 900, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(400, now + 0.3);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24 * (0.5 + power * 0.5), now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.34);
  }

  playSplash(intensity = 0.6): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800 + intensity * 1400, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.38 + intensity * 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(Math.min(0.42, 0.18 + intensity * 0.26), now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4 + intensity * 0.28);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.72);

    // Bubble plop
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
    og.gain.setValueAtTime(0.11 * Math.min(1, intensity), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playNibble(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playBiteAlert(): void {
    if (!this.ctx || !this.masterGain) return;
    this.playSplash(0.75);
    const now = this.ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playHookset(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.13);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playLineSnap(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.18);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playCatchSuccess(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  playCoin(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.51].forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  private playJungleBird(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = 1600 + Math.random() * 900;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.88, t + 0.13);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.032 * this.waterVolume, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
