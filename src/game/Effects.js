// Efeitos visuais não gráficos: faíscas, poeira, fumaça, rastros de tiro,
// marcas de impacto e clarões de luz.
import * as THREE from 'three';
import * as TX from './textures.js';

class Particles {
  constructor(scene, max, size, blending, opacity = 1, gravity = 9) {
    this.max = max;
    this.count = 0;
    this.gravity = gravity;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    const m = new THREE.PointsMaterial({
      size, map: TX.softDotTexture(), vertexColors: true, transparent: true, opacity,
      depthWrite: false, blending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  emit(p, n, speed, color, life = 0.5, dir = null, spread = 1, up = 0) {
    for (let k = 0; k < n; k++) {
      if (this.count >= this.max) return;
      const i = this.count++;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
      if (dir) { vx = dir.x + vx * spread; vy = dir.y + vy * spread; vz = dir.z + vz * spread; }
      const s = speed * (0.4 + Math.random() * 0.8);
      const l = Math.hypot(vx, vy, vz) || 1;
      this.vel[i * 3] = (vx / l) * s; this.vel[i * 3 + 1] = (vy / l) * s + up; this.vel[i * 3 + 2] = (vz / l) * s;
      const v = 0.75 + Math.random() * 0.25;
      this.base[i * 3] = color.r * v; this.base[i * 3 + 1] = color.g * v; this.base[i * 3 + 2] = color.b * v;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.6);
    }
  }

  update(dt) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.count;
        if (i !== last) {
          for (let a = 0; a < 3; a++) {
            this.pos[i * 3 + a] = this.pos[last * 3 + a];
            this.vel[i * 3 + a] = this.vel[last * 3 + a];
            this.base[i * 3 + a] = this.base[last * 3 + a];
          }
          this.life[i] = this.life[last];
          this.maxLife[i] = this.maxLife[last];
        }
        continue;
      }
      this.vel[i * 3 + 1] -= this.gravity * dt;
      const drag = 1 - Math.min(1, dt * 1.5);
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.02) { this.pos[i * 3 + 1] = 0.02; this.vel[i * 3 + 1] *= -0.3; }
      const f = this.life[i] / this.maxLife[i];
      this.col[i * 3] = this.base[i * 3] * f;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
      i++;
    }
    this.geo.setDrawRange(0, this.count);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  clear() { this.count = 0; this.geo.setDrawRange(0, 0); }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Particles(scene, 900, 0.12, THREE.AdditiveBlending, 1, 9);
    this.dust = new Particles(scene, 500, 0.22, THREE.NormalBlending, 0.85, 6);
    this.energy = new Particles(scene, 400, 0.18, THREE.AdditiveBlending, 1, 0);
    this.flames = new Particles(scene, 300, 0.24, THREE.AdditiveBlending, 0.92, -1.2);
    this.flameCore = new Particles(scene, 100, 0.15, THREE.AdditiveBlending, 1, -0.4);

    // fumaça
    this.smokeTex = TX.smokeTexture();
    this.smoke = [];
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: 0x555555, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.smoke.push({ s, life: 0, max: 1, vy: 0, grow: 1 });
    }
    this.smokeIdx = 0;

    // rastros de tiro
    const tg = new THREE.BoxGeometry(0.018, 0.018, 1);
    tg.translate(0, 0, -0.5);
    this.tracers = [];
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      this.tracers.push({ m, life: 0 });
    }
    this.tracerIdx = 0;

    // marcas de impacto
    const hg = new THREE.PlaneGeometry(0.16, 0.16);
    const hm = new THREE.MeshBasicMaterial({ map: TX.holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.holes = [];
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(hg, hm);
      m.visible = false;
      scene.add(m);
      this.holes.push(m);
    }
    this.holeIdx = 0;

    // clarões
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, 10, 2);
      scene.add(l);
      this.lights.push({ l, life: 0, max: 1, power: 0 });
    }
    this.lightIdx = 0;

    // ondas de choque (anéis) ao desativar robôs
    this.rings = [];
    const rg = new THREE.RingGeometry(0.6, 0.8, 32);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x6ff3d6, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ m, life: 0 });
    }
    this.ringIdx = 0;

    this._c = new THREE.Color();
    this._v = new THREE.Vector3();
  }

  sparkBurst(p, n = 12, normal = null, color = 0xffb040) {
    this.sparks.emit(p, n, 6, this._c.setHex(color), 0.45, normal, 0.9, 1.5);
  }

  dustBurst(p, normal, n = 8) {
    this.dust.emit(p, n, 2.5, this._c.setHex(0x8a7558), 0.7, normal, 0.8, 1.2);
  }

  energyBurst(p, n = 20, color = 0xff5030) {
    this.energy.emit(p, n, 3, this._c.setHex(color), 0.35);
  }

  flameJet(origin, direction, n = 3) {
    this.flames.emit(origin, n, 8.5, this._c.setHex(0xff6825), 0.42, direction, 0.3, 0.35);
    this.flameCore.emit(origin, 1, 6.5, this._c.setHex(0xffd36a), 0.2, direction, 0.15, 0.2);
  }

  puff(p, size = 1.2, life = 1.5, color = 0x555555, vy = 0.8) {
    const sm = this.smoke[this.smokeIdx++ % this.smoke.length];
    sm.s.position.copy(p);
    sm.s.material.color.setHex(color);
    sm.s.scale.setScalar(size);
    sm.s.visible = true;
    sm.life = sm.max = life;
    sm.vy = vy;
    sm.size = size;
  }

  tracer(from, to, color = 0xffe0a0) {
    const t = this.tracers[this.tracerIdx++ % this.tracers.length];
    const len = from.distanceTo(to);
    if (len < 0.5) return;
    t.m.position.copy(from);
    t.m.lookAt(to);
    t.m.scale.set(1, 1, len);
    t.m.material.color.setHex(color);
    t.m.material.opacity = 0.9;
    t.m.visible = true;
    t.life = 0.06;
  }

  hole(p, normal) {
    const m = this.holes[this.holeIdx++ % this.holes.length];
    m.position.copy(p).addScaledVector(normal, 0.01);
    m.lookAt(this._v.copy(m.position).add(normal));
    m.rotation.z = Math.random() * 6;
    m.visible = true;
  }

  flash(p, power = 30, life = 0.06, color = 0xffaa55, dist = 10) {
    const L = this.lights[this.lightIdx++ % this.lights.length];
    L.l.position.copy(p);
    L.l.color.setHex(color);
    L.l.distance = dist;
    L.power = power;
    L.l.intensity = power;
    L.life = L.max = life;
  }

  ring(p) {
    const r = this.rings[this.ringIdx++ % this.rings.length];
    r.m.position.set(p.x, 0.08, p.z);
    r.m.scale.setScalar(1);
    r.m.visible = true;
    r.life = 0.6;
  }

  update(dt) {
    this.sparks.update(dt);
    this.dust.update(dt);
    this.energy.update(dt);
    this.flames.update(dt);
    this.flameCore.update(dt);
    for (const sm of this.smoke) {
      if (!sm.s.visible) continue;
      sm.life -= dt;
      if (sm.life <= 0) { sm.s.visible = false; continue; }
      const f = sm.life / sm.max;
      sm.s.position.y += sm.vy * dt;
      sm.s.scale.setScalar(sm.size * (1 + (1 - f) * 1.5));
      sm.s.material.opacity = 0.55 * f;
    }
    for (const t of this.tracers) {
      if (!t.m.visible) continue;
      t.life -= dt;
      if (t.life <= 0) t.m.visible = false;
      else t.m.material.opacity = t.life / 0.06;
    }
    for (const L of this.lights) {
      if (L.life <= 0) continue;
      L.life -= dt;
      L.l.intensity = L.life > 0 ? L.power * (L.life / L.max) : 0;
    }
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.life -= dt;
      if (r.life <= 0) { r.m.visible = false; continue; }
      const f = 1 - r.life / 0.6;
      r.m.scale.setScalar(1 + f * 5);
      r.m.material.opacity = (1 - f) * 0.8;
    }
  }

  clear() {
    this.sparks.clear(); this.dust.clear(); this.energy.clear(); this.flames.clear(); this.flameCore.clear();
    for (const sm of this.smoke) sm.s.visible = false;
    for (const t of this.tracers) t.m.visible = false;
    for (const h of this.holes) h.visible = false;
    for (const L of this.lights) { L.life = 0; L.l.intensity = 0; }
    for (const r of this.rings) r.m.visible = false;
  }
}
