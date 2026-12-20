export class AudioManager {
  constructor({ musicEnabled = true, effectsEnabled = true } = {}) {
    this.musicEnabled = musicEnabled;
    this.effectsEnabled = effectsEnabled;
    this.context = null;
    this.musicGain = null;
    this.effectsGain = null;
    this.musicNodes = [];
    this.noiseBuffer = null;
    this.motorGain = null;
    this.motorOscillator = null;
    this.lavaGain = null;
    this.ambienceStarted = false;
    this.motorActive = false;
    this.lastMotorSpeed = -1;
  }

  ensureContext() {
    if (this.context) return this.context;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    this.context = new AudioContextClass();
    this.musicGain = this.context.createGain();
    this.effectsGain = this.context.createGain();
    this.musicGain.connect(this.context.destination);
    this.effectsGain.connect(this.context.destination);
    this.musicGain.gain.value = this.musicEnabled ? 0.42 : 0;
    this.effectsGain.gain.value = this.effectsEnabled ? 0.55 : 0;
    return this.context;
  }

  start() {
    const context = this.ensureContext();
    if (!context) return;
    if (context.state === 'suspended') context.resume();
    this.startMusic();
    this.startAmbience();
  }

  startMusic() {
    const context = this.ensureContext();
    if (!context || this.musicNodes.length) return;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.connect(this.musicGain);
    for (const [frequency, type, volume] of [[55, 'sine', 0.17], [82.41, 'triangle', 0.055], [110, 'sine', 0.035]]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start();
      this.musicNodes.push(oscillator, gain);
    }
    this.musicNodes.push(filter);
    this.playMusicNote();
  }

  playMusicNote() {
    if (!this.context || !this.musicNodes.length) return;
    const sequence = [146.83, 174.61, 220, 196, 164.81, 130.81];
    const index = Math.floor(this.context.currentTime / 3.2) % sequence.length;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 850;
    oscillator.type = 'sine';
    oscillator.frequency.value = sequence[index];
    envelope.gain.setValueAtTime(0.0001, this.context.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.032, this.context.currentTime + 0.35);
    envelope.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + 2.8);
    oscillator.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.musicGain);
    oscillator.start();
    oscillator.stop(this.context.currentTime + 2.85);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      filter.disconnect();
      envelope.disconnect();
    }, { once: true });
    this.musicTimer = window.setTimeout(() => this.playMusicNote(), 3200);
  }

  startAmbience() {
    const context = this.ensureContext();
    if (!context || this.ambienceStarted) return;
    this.ambienceStarted = true;
    const lavaSource = context.createBufferSource();
    const lavaFilter = context.createBiquadFilter();
    this.lavaGain = context.createGain();
    lavaSource.buffer = this.getNoiseBuffer();
    lavaSource.loop = true;
    lavaFilter.type = 'lowpass';
    lavaFilter.frequency.value = 240;
    this.lavaGain.gain.value = 0.018;
    lavaSource.connect(lavaFilter);
    lavaFilter.connect(this.lavaGain);
    this.lavaGain.connect(this.effectsGain);
    lavaSource.start();
    this.lavaSource = lavaSource;
    this.lavaFilter = lavaFilter;

    this.motorOscillator = context.createOscillator();
    this.motorOscillator.type = 'sawtooth';
    this.motorOscillator.frequency.value = 42;
    const motorFilter = context.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 115;
    this.motorGain = context.createGain();
    this.motorGain.gain.value = 0;
    this.motorOscillator.connect(motorFilter);
    motorFilter.connect(this.motorGain);
    this.motorGain.connect(this.effectsGain);
    this.motorOscillator.start();
    this.motorFilter = motorFilter;
  }

  getNoiseBuffer() {
    if (this.noiseBuffer) return this.noiseBuffer;
    const context = this.context;
    this.noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
    return this.noiseBuffer;
  }

  tone(frequency, duration, volume = 0.12, type = 'sine', delay = 0) {
    const context = this.ensureContext();
    if (!context || !this.effectsEnabled) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.effectsGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  noise(duration, volume = 0.12, cutoff = 1000, delay = 0) {
    const context = this.ensureContext();
    if (!context || !this.effectsEnabled) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = this.getNoiseBuffer();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.effectsGain);
    source.start(start);
    source.stop(start + duration);
    source.addEventListener('ended', () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  adjust(resistance = 5) {
    this.tone(300 + resistance * 38, 0.13, 0.09, 'triangle');
    this.tone(520 + resistance * 26, 0.2, 0.035, 'sine', 0.035);
  }

  collision() {
    this.tone(78, 0.28, 0.21, 'sawtooth');
    this.noise(0.24, 0.16, 620);
  }

  shadowWarning() {
    this.tone(480, 0.28, 0.08, 'sine');
    this.tone(330, 0.42, 0.09, 'sine', 0.24);
  }

  vent() {
    this.tone(64, 0.62, 0.18, 'sawtooth');
    this.noise(0.82, 0.15, 700);
  }

  lava() {
    this.noise(0.5, 0.1, 1500);
    this.tone(115, 0.42, 0.07, 'triangle');
  }

  victory() {
    [261.63, 329.63, 392, 523.25].forEach((frequency, index) =>
      this.tone(frequency, 0.8, 0.11, 'sine', index * 0.17));
  }

  gameOver() {
    [220, 164.81, 110, 73.42].forEach((frequency, index) =>
      this.tone(frequency, 0.48, 0.13, 'triangle', index * 0.19));
  }

  setConveyor(speed = 0, active = true) {
    const context = this.ensureContext();
    if (!context || !this.motorGain) return;
    if (active === this.motorActive && Math.abs(speed - this.lastMotorSpeed) < 0.02) return;
    this.motorActive = active;
    this.lastMotorSpeed = speed;
    const now = context.currentTime;
    const target = active && this.effectsEnabled ? 0.035 : 0;
    this.motorGain.gain.cancelScheduledValues(now);
    this.motorGain.gain.setTargetAtTime(target, now, 0.18);
    this.motorOscillator.frequency.setTargetAtTime(34 + speed * 13, now, 0.2);
    this.motorFilter.frequency.setTargetAtTime(80 + speed * 36, now, 0.2);
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (this.ensureContext()) this.musicGain.gain.setTargetAtTime(enabled ? 0.42 : 0, this.context.currentTime, 0.04);
  }

  setEffectsEnabled(enabled) {
    this.effectsEnabled = enabled;
    if (this.ensureContext()) {
      this.effectsGain.gain.setTargetAtTime(enabled ? 0.55 : 0, this.context.currentTime, 0.04);
      if (this.motorGain) this.motorGain.gain.setTargetAtTime(enabled && this.motorActive ? 0.035 : 0, this.context.currentTime, 0.04);
    }
  }

  stop() {
    if (!this.context) return;
    if (this.musicTimer) window.clearTimeout(this.musicTimer);
    this.musicNodes.forEach((node) => {
      if (typeof node.stop === 'function') node.stop();
      node.disconnect();
    });
    this.musicNodes = [];
    this.ambienceStarted = false;
    if (this.lavaSource) this.lavaSource.stop();
    if (this.lavaSource) this.lavaSource.disconnect();
    if (this.lavaFilter) this.lavaFilter.disconnect();
    if (this.lavaGain) this.lavaGain.disconnect();
    if (this.motorOscillator) this.motorOscillator.stop();
    if (this.motorOscillator) this.motorOscillator.disconnect();
    if (this.motorFilter) this.motorFilter.disconnect();
    if (this.motorGain) this.motorGain.disconnect();
    this.lavaSource = null;
    this.motorOscillator = null;
    this.lavaGain = null;
    this.motorGain = null;
    this.motorFilter = null;
    this.lavaFilter = null;
    this.motorActive = false;
    this.lastMotorSpeed = -1;
  }
}
