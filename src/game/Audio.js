// Sons 100% sintetizados com WebAudio (nenhum arquivo de áudio externo).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.listener = { x: 0, z: 0, yaw: 0 };
    this.flameSources = new Set();
    this.flameStopTimer = null;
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

    // Bus de armas com compressão leve, saturação e reverberação procedural.
    this.weaponBus = c.createGain();
    this.weaponBus.gain.value = 0.82;
    this.weaponDrive = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < curve.length; i++) {
      const x = (i * 2) / (curve.length - 1) - 1;
      curve[i] = Math.tanh(x * 1.35) / Math.tanh(1.35);
    }
    this.weaponDrive.curve = curve;
    this.weaponDrive.oversample = '2x';
    this.weaponComp = c.createDynamicsCompressor();
    this.weaponComp.threshold.value = -10;
    this.weaponComp.ratio.value = 3.5;
    this.weaponBus.connect(this.weaponDrive);
    this.weaponDrive.connect(this.weaponComp);
    this.weaponComp.connect(this.master);

    const echo = c.createDelay(0.45);
    echo.delayTime.value = 0.105;
    const feedback = c.createGain();
    feedback.gain.value = 0.16;
    const echoWet = c.createGain();
    echoWet.gain.value = 0.1;
    this.weaponBus.connect(echo);
    echo.connect(feedback);
    feedback.connect(echo);
    echo.connect(echoWet);
    echoWet.connect(this.master);

    const reverb = c.createConvolver();
    const impulseLength = Math.floor(c.sampleRate * 0.42);
    const impulse = c.createBuffer(2, impulseLength, c.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = 0; i < impulseLength; i++) {
        const fade = 1 - i / impulseLength;
        samples[i] = (Math.random() * 2 - 1) * fade * fade * 0.34;
      }
    }
    reverb.buffer = impulse;
    const reverbWet = c.createGain();
    reverbWet.gain.value = 0.12;
    this.weaponBus.connect(reverb);
    reverb.connect(reverbWet);
    reverbWet.connect(this.master);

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
  out(pos, gain = 1, lowpass = null) {
    const c = this.ctx;
    const g = c.createGain();
    let route = g;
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
        route = p;
      }
    }
    if (lowpass) {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      filter.Q.value = 0.65;
      route.connect(filter);
      filter.connect(this.master);
    } else route.connect(this.master);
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
    const pitch = 0.96 + Math.random() * 0.08;
    const volume = 0.94 + Math.random() * 0.12;
    const dest = this.weaponBus || this.master;
    const specs = {
      pistol: {
        crack: [0.085, 'highpass', 5200, 1050, 0.76],
        body: [185, 58, 0.115, 'triangle', 0.48],
        click: [1500, 540, 0.035, 'square', 0.08],
      },
      shotgun: {
        crack: [0.23, 'bandpass', 1850, 360, 1.15],
        body: [94, 30, 0.31, 'sine', 0.95],
        click: [760, 220, 0.11, 'triangle', 0.26],
      },
      smg: {
        crack: [0.052, 'highpass', 6100, 1750, 0.56],
        body: [260, 96, 0.065, 'triangle', 0.36],
        click: [1380, 720, 0.04, 'square', 0.12],
      },
      rifle: {
        crack: [0.15, 'bandpass', 3900, 650, 0.96],
        body: [132, 38, 0.19, 'sawtooth', 0.42],
        click: [920, 280, 0.075, 'triangle', 0.22],
      },
      sniper: {
        crack: [0.24, 'highpass', 4700, 420, 1.12],
        body: [106, 26, 0.42, 'sawtooth', 0.78],
        click: [720, 115, 0.18, 'triangle', 0.34],
      },
    };
    const spec = specs[id] || specs.rifle;
    const [crackDur, crackType, crackFreq, crackEnd, crackGain] = spec.crack;
    const [bodyFreq, bodyEnd, bodyDur, bodyType, bodyGain] = spec.body;
    const [clickFreq, clickEnd, clickDur, clickType, clickGain] = spec.click;
    this.noiseHit({
      dur: crackDur, type: crackType, freq: crackFreq * pitch, freqEnd: crackEnd * pitch,
      gain: crackGain * volume, attack: 0.001, dest,
    });
    this.tone({
      freq: bodyFreq * pitch, freqEnd: bodyEnd * pitch, dur: bodyDur,
      type: bodyType, gain: bodyGain * volume, attack: 0.002, dest,
    });
    this.tone({
      freq: clickFreq * pitch, freqEnd: clickEnd * pitch, dur: clickDur,
      type: clickType, gain: clickGain * volume, attack: 0.001, delay: crackDur * 0.18, dest,
    });
    if (id === 'sniper') {
      this.noiseHit({ dur: 0.19, type: 'bandpass', freq: 1250 * pitch, freqEnd: 280, gain: 0.24 * volume, attack: 0.01, dest });
      this.tone({ freq: 190, freqEnd: 72, dur: 0.3, type: 'triangle', gain: 0.22 * volume, delay: 0.2, dest });
    }
  }

  setFlame(active, source = 'local') {
    if (!this.ctx) return;
    const wasActive = this.flameSources.has(source);
    if (wasActive === active) return;
    if (active) this.flameSources.add(source);
    else this.flameSources.delete(source);
    const c = this.ctx, now = c.currentTime;
    if (this.flameSources.size) {
      clearTimeout(this.flameStopTimer);
      this.flameStopTimer = null;
      if (!this.flameNodes) {
        const noise = c.createBufferSource();
        noise.buffer = this.noise;
        noise.loop = true;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 720;
        filter.Q.value = 0.5;
        const hiss = c.createGain();
        hiss.gain.value = 0.12;
        noise.connect(filter);
        filter.connect(hiss);
        const oscillator = c.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 68;
        const rumble = c.createBiquadFilter();
        rumble.type = 'lowpass';
        rumble.frequency.value = 240;
        const body = c.createGain();
        body.gain.value = 0.075;
        oscillator.connect(rumble);
        rumble.connect(body);
        const envelope = c.createGain();
        envelope.gain.value = 0.0001;
        hiss.connect(envelope);
        body.connect(envelope);
        envelope.connect(this.weaponBus || this.master);
        this.flameNodes = { noise, oscillator, gains: [envelope] };
        noise.start();
        oscillator.start();
      }
    }
    if (this.flameNodes) {
      const target = this.flameSources.size ? 1 : 0.0001;
      // O ganho de cada camada é baixo; esta automação evita cortes audíveis.
      if (!this.flameSources.size && !this.flameStopTimer) {
        this.flameStopTimer = setTimeout(() => {
          const nodes = this.flameNodes;
          if (!nodes || this.flameSources.size) return;
          try { nodes.noise.stop(); nodes.oscillator.stop(); } catch { /* nó já encerrado */ }
          this.flameNodes = null;
          this.flameStopTimer = null;
        }, 240);
      }
      // Envelopes nos próprios buses dos dois osciladores.
      const duration = 0.07;
      if (this.flameNodes.gains) {
        for (const gain of this.flameNodes.gains) {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(target, now, duration);
        }
      }
    }
  }

  casing() {
    if (!this.ctx) return;
    const dest = this.weaponBus || this.master;
    const pitch = 0.9 + Math.random() * 0.2;
    this.noiseHit({ dur: 0.055, type: 'bandpass', freq: 6200 * pitch, freqEnd: 2600, gain: 0.13, attack: 0.001, dest });
    this.tone({ freq: 1480 * pitch, freqEnd: 730, dur: 0.075, type: 'triangle', gain: 0.11, dest });
  }

  meleeSwing() {
    if (!this.ctx) return;
    const dest = this.weaponBus || this.master;
    this.noiseHit({ dur: 0.22, type: 'bandpass', freq: 3100, freqEnd: 780, gain: 0.32, attack: 0.012, dest });
    this.tone({ freq: 520, freqEnd: 180, dur: 0.18, type: 'sine', gain: 0.12, dest });
  }

  meleeImpact(pos) {
    if (!this.ctx) return;
    const dest = this.out(pos, 0.8);
    this.noiseHit({ dur: 0.12, type: 'bandpass', freq: 3200, freqEnd: 900, gain: 0.42, attack: 0.001, dest });
    this.tone({ freq: 2100, freqEnd: 580, dur: 0.17, type: 'triangle', gain: 0.42, dest });
    this.tone({ freq: 180, freqEnd: 70, dur: 0.12, type: 'sine', gain: 0.25, dest });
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
    const L = this.listener;
    const dist = Math.hypot(pos.x - L.x, pos.z - L.z);
    const cutoff = Math.max(600, 5000 - dist * 105);
    const o = this.out(pos, 0.9, cutoff);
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

  dogStep(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.34, 2600);
    this.noiseHit({ dur: 0.055, type: 'bandpass', freq: 1750, freqEnd: 650, gain: 0.42, attack: 0.001, dest: o });
    this.tone({ freq: 230, freqEnd: 105, dur: 0.075, type: 'triangle', gain: 0.3, attack: 0.002, dest: o });
  }

  dogGrowl(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.72, 1250);
    this.tone({ freq: 185, freqEnd: 58, dur: 0.48, type: 'sawtooth', gain: 0.48, attack: 0.035, dest: o });
    this.tone({ freq: 92, freqEnd: 38, dur: 0.42, type: 'triangle', gain: 0.38, attack: 0.02, dest: o });
    this.noiseHit({ dur: 0.36, type: 'lowpass', freq: 720, freqEnd: 180, gain: 0.38, attack: 0.025, dest: o });
  }

  dogBite(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.78, 3400);
    this.noiseHit({ dur: 0.09, type: 'bandpass', freq: 2100, freqEnd: 650, gain: 0.55, attack: 0.001, dest: o });
    this.tone({ freq: 310, freqEnd: 95, dur: 0.14, type: 'square', gain: 0.26, dest: o });
  }

  sentryShot(pos) {
    if (!this.ctx) return;
    const o = this.out(pos, 0.82, 4400);
    const pitch = 0.94 + Math.random() * 0.12;
    this.noiseHit({ dur: 0.095, type: 'bandpass', freq: 3100 * pitch, freqEnd: 620, gain: 0.64, attack: 0.001, dest: o });
    this.tone({ freq: 145 * pitch, freqEnd: 48, dur: 0.22, type: 'triangle', gain: 0.48, attack: 0.003, dest: o });
    this.tone({ freq: 880 * pitch, freqEnd: 220, dur: 0.075, type: 'square', gain: 0.13, delay: 0.018, dest: o });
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
