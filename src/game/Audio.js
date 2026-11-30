// Sons 100% sintetizados com WebAudio (nenhum arquivo de áudio externo).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.listener = { x: 0, z: 0, yaw: 0 };
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      this.ctx = null;
      return;
    }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 6;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.comp);
    this.comp.connect(c.destination);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  // nó de saída com pan/atenuação conforme posição no mundo
  out(pos, gain = 1) {
    const c = this.ctx;
    const g = c.createGain();
    let vol = gain;
    if (pos) {
      const L = this.listener;
      const dx = pos.x - L.x, dz = pos.z - L.z;
      const dist = Math.hypot(dx, dz);
      vol = gain / (1 + dist * 0.09);
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
        p.pan.value = dist > 0.01 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) * 0.85 : 0;
        g.connect(p);
        p.connect(this.master);
      } else g.connect(this.master);
    } else g.connect(this.master);
    g.gain.value = vol;
    return g;
  }

  noiseHit({ dur = 0.2, type = 'lowpass', freq = 2000, freqEnd = null, q = 0.7, gain = 1, attack = 0.002, dest }) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  tone({ freq = 440, freqEnd = null, dur = 0.15, type = 'sine', gain = 0.5, delay = 0, attack = 0.005, dest }) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  shot(id) {
    if (!this.ctx) return;
    switch (id) {
      case 'pistol':
        this.noiseHit({ dur: 0.16, freq: 3800, freqEnd: 600, gain: 0.8 });
        this.tone({ freq: 180, freqEnd: 60, dur: 0.12, type: 'triangle', gain: 0.7 });
        break;
      case 'shotgun':
        this.noiseHit({ dur: 0.45, freq: 2200, freqEnd: 200, gain: 1.2 });
        this.tone({ freq: 110, freqEnd: 35, dur: 0.3, type: 'sine', gain: 1.0 });
        this.tone({ freq: 900, freqEnd: 500, dur: 0.05, type: 'square', gain: 0.1, delay: 0.32 });
        this.tone({ freq: 700, freqEnd: 400, dur: 0.05, type: 'square', gain: 0.1, delay: 0.42 });
        break;
      case 'smg':
        this.noiseHit({ dur: 0.09, freq: 5000, freqEnd: 1200, gain: 0.55 });
        this.tone({ freq: 240, freqEnd: 90, dur: 0.07, type: 'triangle', gain: 0.45 });
        break;
      case 'rifle':
      default:
        this.noiseHit({ dur: 0.22, freq: 3000, freqEnd: 400, gain: 0.95 });
        this.tone({ freq: 140, freqEnd: 45, dur: 0.16, type: 'sawtooth', gain: 0.35 });
        this.tone({ freq: 90, freqEnd: 40, dur: 0.2, type: 'sine', gain: 0.7 });
        break;
    }
  }

  empty() { if (this.ctx) this.tone({ freq: 1400, freqEnd: 900, dur: 0.04, type: 'square', gain: 0.15 }); }

  reload(dur) {
    if (!this.ctx) return;
    this.tone({ freq: 600, freqEnd: 300, dur: 0.06, type: 'square', gain: 0.15 });
    this.noiseHit({ dur: 0.08, type: 'bandpass', freq: 1800, gain: 0.3 });
    const late = Math.max(0.2, dur - 0.25);
    this.tone({ freq: 900, freqEnd: 500, dur: 0.05, type: 'square', gain: 0.18, delay: late });
    this.tone({ freq: 1300, freqEnd: 700, dur: 0.05, type: 'square', gain: 0.18, delay: late + 0.12 });
  }

  reloadStart(id) {
    if (!this.ctx) return;
    if (id === 'shotgun') {
      this.noiseHit({ dur: 0.09, type: 'bandpass', freq: 1200, freqEnd: 700, gain: 0.2 });
      this.tone({ freq: 380, freqEnd: 240, dur: 0.08, type: 'triangle', gain: 0.16 });
      return;
    }
    this.tone({ freq: 520, freqEnd: 300, dur: 0.07, type: 'triangle', gain: 0.18 });
    this.noiseHit({ dur: 0.08, type: 'bandpass', freq: 1900, freqEnd: 900, gain: 0.22 });
  }

  reloadStep(id, step) {
    if (!this.ctx) return;
    if (id === 'shotgun') {
      if (step === 'shell') {
        this.noiseHit({ dur: 0.055, type: 'bandpass', freq: 2600, freqEnd: 1200, gain: 0.22 });
        this.tone({ freq: 980, freqEnd: 620, dur: 0.045, type: 'square', gain: 0.1 });
      } else {
        this.noiseHit({ dur: 0.09, type: 'bandpass', freq: 1500, freqEnd: 500, gain: 0.26 });
        this.tone({ freq: 240, freqEnd: 110, dur: 0.11, type: 'triangle', gain: 0.18 });
      }
      return;
    }
    if (step === 'magOut') {
      this.noiseHit({ dur: 0.075, type: 'bandpass', freq: 1700, freqEnd: 700, gain: 0.26 });
      this.tone({ freq: 320, freqEnd: 180, dur: 0.07, type: 'triangle', gain: 0.16 });
    } else if (step === 'magIn') {
      this.noiseHit({ dur: 0.06, type: 'bandpass', freq: 2800, freqEnd: 1100, gain: 0.28 });
      this.tone({ freq: 760, freqEnd: 420, dur: 0.065, type: 'square', gain: 0.12 });
    } else if (step === 'bolt') {
      this.noiseHit({ dur: 0.12, type: 'bandpass', freq: 2200, freqEnd: 600, gain: 0.24 });
      this.tone({ freq: 430, freqEnd: 170, dur: 0.1, type: 'sawtooth', gain: 0.1 });
    }
  }

  switchWeapon() { if (this.ctx) this.noiseHit({ dur: 0.1, type: 'bandpass', freq: 2500, q: 2, gain: 0.25 }); }

  hit(head) {
    if (!this.ctx) return;
    this.tone({ freq: head ? 1900 : 1300, dur: 0.06, type: 'square', gain: 0.12 });
    this.noiseHit({ dur: 0.07, type: 'highpass', freq: 3500, gain: 0.25 });
  }

  metalImpact(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.5);
    this.tone({ freq: 2400 + Math.random() * 800, freqEnd: 1200, dur: 0.08, type: 'triangle', gain: 0.4, dest: o });
  }

  dirtImpact(pos) {
    if (!this.ctx) return;
    this.noiseHit({ dur: 0.08, type: 'lowpass', freq: 900, gain: 0.25, dest: this.out(pos, 0.6) });
  }

  enemyShot(pos, drone) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.9);
    if (drone) this.tone({ freq: 1600, freqEnd: 400, dur: 0.18, type: 'sawtooth', gain: 0.25, dest: o });
    else this.tone({ freq: 700, freqEnd: 120, dur: 0.25, type: 'square', gain: 0.3, dest: o });
    this.noiseHit({ dur: 0.1, type: 'bandpass', freq: 1500, gain: 0.3, dest: o });
  }

  melee(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 1);
    this.noiseHit({ dur: 0.15, freq: 600, gain: 0.8, dest: o });
    this.tone({ freq: 90, freqEnd: 40, dur: 0.15, gain: 0.6, dest: o });
  }

  hurt() {
    if (!this.ctx) return;
    this.tone({ freq: 220, freqEnd: 110, dur: 0.18, type: 'sawtooth', gain: 0.25 });
    this.noiseHit({ dur: 0.12, freq: 800, gain: 0.35 });
  }

  explode(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 1.3);
    this.noiseHit({ dur: 0.9, freq: 1600, freqEnd: 80, gain: 1.0, dest: o });
    this.tone({ freq: 80, freqEnd: 25, dur: 0.7, gain: 0.9, dest: o });
    this.tone({ freq: 1200, freqEnd: 200, dur: 0.4, type: 'square', gain: 0.08, dest: o });
  }

  step(run) { if (this.ctx) this.noiseHit({ dur: 0.06, freq: run ? 700 : 500, gain: run ? 0.12 : 0.08 }); }
  land() { if (this.ctx) this.noiseHit({ dur: 0.12, freq: 400, gain: 0.3 }); }

  pickup() {
    if (!this.ctx) return;
    this.tone({ freq: 660, dur: 0.08, type: 'triangle', gain: 0.25 });
    this.tone({ freq: 990, dur: 0.12, type: 'triangle', gain: 0.25, delay: 0.08 });
  }

  waveStart() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) this.tone({ freq: 440, dur: 0.18, type: 'square', gain: 0.12, delay: i * 0.3 });
    this.tone({ freq: 880, dur: 0.4, type: 'square', gain: 0.14, delay: 0.9 });
  }

  waveClear() {
    if (!this.ctx) return;
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.22, delay: i * 0.12 }));
  }

  defeat() {
    if (!this.ctx) return;
    [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.45, type: 'sawtooth', gain: 0.15, delay: i * 0.28 }));
  }

  victory() {
    if (!this.ctx) return;
    [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.35, type: 'triangle', gain: 0.25, delay: i * 0.16 }));
  }
}
