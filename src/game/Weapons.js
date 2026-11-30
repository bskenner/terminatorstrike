// Armas: atributos, disparo por raycast, recarga, mira (botão direito),
// recuo e modelos em primeira pessoa feitos com formas simples.
import * as THREE from 'three';
import * as TX from './textures.js';

export const WEAPONS = [
  {
    id: 'pistol', slot: 1, name: 'Pistola P9 Falcão', auto: false,
    damage: 28, pellets: 1, rpm: 330, mag: 12, reserve: 60, reload: 1.35,
    spread: 0.008, moveSpread: 0.03, recoil: 0.022, bloom: 0.012, range: 120, falloff: 0.25, adsFov: 58,
  },
  {
    id: 'shotgun', slot: 2, name: 'Shotgun Trovão-12', auto: false,
    damage: 13, pellets: 9, rpm: 68, mag: 6, reserve: 30, reload: 2.8,
    spread: 0.07, moveSpread: 0.02, recoil: 0.075, bloom: 0.0, range: 40, falloff: 0.8, adsFov: 62,
  },
  {
    id: 'smg', slot: 3, name: 'Metralhadora Vespa', auto: true,
    damage: 14, pellets: 1, rpm: 820, mag: 45, reserve: 225, reload: 2.1,
    spread: 0.028, moveSpread: 0.025, recoil: 0.011, bloom: 0.004, range: 90, falloff: 0.4, adsFov: 55,
  },
  {
    id: 'rifle', slot: 4, name: 'Rifle Lobo-47 (estilo AK)', auto: true,
    damage: 34, pellets: 1, rpm: 600, mag: 30, reserve: 120, reload: 2.5,
    spread: 0.012, moveSpread: 0.05, recoil: 0.024, bloom: 0.007, range: 160, falloff: 0.15, adsFov: 45,
  },
];

const BASE_FOV = 75;
const HIP = new THREE.Vector3(0.2, -0.2, -0.62);
const ADS = new THREE.Vector3(0, -0.085, -0.52);

function mat(color, rough = 0.5, metal = 0.6, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
}

function part(group, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  group.add(m);
  return m;
}

// Constrói o modelo da arma. A origem fica na mira (linha de visada),
// e retorna também o ponto do cano e o carregador (para animação).
function buildModel(id) {
  const g = new THREE.Group();
  const dark = mat(0x30373a, 0.55, 0.3);
  const gun = mat(0x4d585d, 0.45, 0.35);
  const accent = mat(0xffb627, 0.4, 0.3, { emissive: 0x332200 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x6ff3d6 });
  const wood = new THREE.MeshStandardMaterial({ map: TX.planksTexture(), color: 0xb07a4a, roughness: 0.7 });
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r, l, s = 10) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);
  let muzzle = new THREE.Vector3(), magMesh;

  if (id === 'pistol') {
    part(g, B(0.05, 0.06, 0.24), gun, 0, -0.04, -0.02);
    part(g, B(0.046, 0.03, 0.22), dark, 0, -0.085, -0.03);
    part(g, B(0.045, 0.13, 0.06), dark, 0, -0.15, 0.06, 0.25);
    part(g, B(0.012, 0.02, 0.012), glow, 0, -0.003, -0.12);
    part(g, B(0.03, 0.015, 0.012), glow, 0, -0.003, 0.08);
    part(g, B(0.052, 0.012, 0.08), accent, 0, -0.04, 0.03);
    magMesh = part(g, B(0.035, 0.1, 0.045), accent, 0, -0.18, 0.065, 0.25);
    muzzle.set(0, -0.04, -0.15);
  } else if (id === 'shotgun') {
    part(g, C(0.022, 0.62), gun, 0, -0.04, -0.28);
    part(g, C(0.02, 0.5), dark, 0, -0.085, -0.24);
    part(g, B(0.07, 0.08, 0.3), dark, 0, -0.06, 0.06);
    const pump = part(g, B(0.065, 0.05, 0.16), wood, 0, -0.09, -0.24);
    part(g, B(0.06, 0.1, 0.28), wood, 0, -0.1, 0.32, 0.18);
    part(g, B(0.05, 0.11, 0.05), dark, 0, -0.14, 0.13, 0.3);
    part(g, B(0.01, 0.02, 0.01), glow, 0, -0.008, -0.57);
    part(g, B(0.072, 0.015, 0.1), accent, 0, -0.02, 0.05);
    magMesh = pump;
    muzzle.set(0, -0.04, -0.6);
  } else if (id === 'smg') {
    part(g, B(0.06, 0.08, 0.36), gun, 0, -0.06, -0.02);
    part(g, C(0.016, 0.16), dark, 0, -0.05, -0.27);
    part(g, B(0.04, 0.04, 0.2), dark, 0, -0.005, 0.0);
    part(g, B(0.03, 0.03, 0.03), glow, 0, 0.015, 0.04);
    part(g, B(0.045, 0.12, 0.05), dark, 0, -0.15, 0.08, 0.2);
    part(g, B(0.04, 0.04, 0.22), dark, 0, -0.07, 0.26);
    part(g, B(0.062, 0.02, 0.2), accent, 0, -0.1, -0.05);
    magMesh = part(g, B(0.04, 0.2, 0.05), accent, 0, -0.18, -0.07, -0.1);
    muzzle.set(0, -0.05, -0.36);
  } else {
    // rifle estilo AK: carregador curvo, guarda-mão de madeira
    part(g, B(0.065, 0.085, 0.42), gun, 0, -0.06, 0.0);
    part(g, C(0.016, 0.42), dark, 0, -0.04, -0.4);
    part(g, B(0.06, 0.06, 0.24), wood, 0, -0.065, -0.3);
    part(g, C(0.012, 0.3), dark, 0, -0.012, -0.32);
    part(g, B(0.012, 0.03, 0.012), glow, 0, 0.0, -0.58);
    part(g, B(0.03, 0.02, 0.02), glow, 0, -0.002, 0.08);
    part(g, B(0.05, 0.12, 0.05), wood, 0, -0.15, 0.13, 0.3);
    part(g, B(0.055, 0.1, 0.3), wood, 0, -0.1, 0.36, 0.08);
    part(g, B(0.067, 0.015, 0.14), accent, 0, -0.02, 0.06);
    magMesh = new THREE.Group();
    magMesh.position.set(0, -0.1, -0.08);
    for (let i = 0; i < 4; i++) part(magMesh, B(0.04, 0.06, 0.06), dark, 0, -0.03 - i * 0.05, -i * 0.018, -0.25 - i * 0.05);
    g.add(magMesh);
    muzzle.set(0, -0.04, -0.62);
  }
  // braço/luva estilizado
  const glove = mat(0x2d3a2f, 0.9, 0.05);
  part(g, B(0.08, 0.08, 0.3), glove, 0.04, -0.2, 0.25, 0.4);
  if (id !== 'pistol') part(g, B(0.07, 0.07, 0.26), glove, -0.06, -0.15, -0.1, 0.3, 0.4);

  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return { group: g, muzzle, magMesh, magRest: magMesh.position.clone() };
}

export class WeaponSystem {
  constructor(game) {
    this.game = game;
    this.models = WEAPONS.map((w) => buildModel(w.id));
    this.holder = new THREE.Group();
    game.viewCamera.add(this.holder);
    for (const m of this.models) { m.group.visible = false; this.holder.add(m.group); }

    // clarão do cano no modelo
    const fm = new THREE.MeshBasicMaterial({ map: TX.flashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm);
    this.flash.visible = false;
    this.holder.add(this.flash);
    this.flashT = 0;

    this._dir = new THREE.Vector3();
    this._o = new THREE.Vector3();
    this._muz = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.state = WEAPONS.map((w) => ({ mag: w.mag, reserve: w.reserve }));
    this.current = 3; // começa com o rifle
    this.cooldown = 0;
    this.reloading = 0;
    this.reloadTotal = 0;
    this.switching = 0;
    this.ads = false;
    this.adsT = 0;
    this.bloomAcc = 0;
    this.trigger = false;
    this.semiReady = true;
    this.kickZ = 0;
    this.kickRot = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.shotsFired = 0;
    this.hits = 0;
    this.select(3, true);
  }

  get def() { return WEAPONS[this.current]; }
  get cur() { return this.state[this.current]; }

  select(i, instant = false) {
    if (i < 0 || i >= WEAPONS.length) return;
    if (i === this.current && !instant) return;
    this.current = i;
    this.reloading = 0;
    this.switching = instant ? 0 : 0.35;
    this.cooldown = instant ? 0 : 0.3;
    this.models.forEach((m, k) => (m.group.visible = k === i));
    const m = this.models[i];
    this.flash.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -0.03));
    if (!instant) this.game.sfx.switchWeapon();
    this.game.ui.weaponChanged(this);
  }

  cycle(dir) {
    this.select((this.current + dir + WEAPONS.length) % WEAPONS.length);
  }

  startReload() {
    const d = this.def, s = this.cur;
    if (this.reloading > 0 || this.switching > 0) return;
    if (s.mag >= d.mag || s.reserve <= 0) return;
    this.reloading = this.reloadTotal = d.reload;
    this.game.sfx.reload(d.reload);
    this.game.ui.showMessage('Recarregando', d.reload, '');
  }

  finishReload() {
    const d = this.def, s = this.cur;
    const need = d.mag - s.mag;
    const take = Math.min(need, s.reserve);
    s.mag += take;
    s.reserve -= take;
    this.game.ui.hideMessageIf('Recarregando');
  }

  setTrigger(down) {
    this.trigger = down;
    if (!down) this.semiReady = true;
  }

  currentSpread() {
    const d = this.def, p = this.game.player;
    let s = d.spread + d.moveSpread * p.speed01 + this.bloomAcc;
    if (!p.onGround) s += 0.06;
    if (this.adsT > 0.5 && d.id !== 'shotgun') s *= 0.45;
    else if (this.adsT > 0.5) s *= 0.8;
    return s;
  }

  update(dt) {
    const g = this.game, d = this.def, s = this.cur;
    this.cooldown -= dt;
    if (this.switching > 0) this.switching = Math.max(0, this.switching - dt);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) { this.reloading = 0; this.finishReload(); }
    }
    // mira
    const wantAds = g.input.mouse[2] && this.reloading <= 0 && this.switching <= 0 && !g.player.running;
    this.ads = wantAds;
    this.adsT += ((wantAds ? 1 : 0) - this.adsT) * Math.min(1, dt * 14);
    const fov = BASE_FOV + (d.adsFov - BASE_FOV) * this.adsT;
    if (Math.abs(g.camera.fov - fov) > 0.01) { g.camera.fov = fov; g.camera.updateProjectionMatrix(); }

    this.bloomAcc = Math.max(0, this.bloomAcc - dt * 0.08);

    // disparo
    if (this.trigger && this.cooldown <= 0 && this.switching <= 0 && this.reloading <= 0 && g.player.alive) {
      if (d.auto || this.semiReady) {
        if (s.mag > 0) this.fire();
        else {
          this.semiReady = false;
          this.cooldown = 0.25;
          g.sfx.empty();
          if (s.reserve > 0) this.startReload();
          else g.ui.showMessage('Sem munição — troque de arma', 1.2, 'danger');
        }
      }
    }
    if (s.mag === 0 && s.reserve > 0 && this.reloading <= 0 && this.switching <= 0 && this.cooldown <= -0.15) this.startReload();

    this.animate(dt);
  }

  fire() {
    const g = this.game, d = this.def, s = this.cur, cam = g.camera;
    s.mag--;
    this.cooldown = 60 / d.rpm;
    this.semiReady = false;
    this.shotsFired++;
    const spread = this.currentSpread();
    cam.getWorldDirection(this._fwd);
    this._right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    this._o.copy(cam.position);
    // posição aproximada do cano no mundo (para o rastro)
    const hip = 1 - this.adsT;
    this._muz.copy(cam.position).addScaledVector(this._fwd, 0.7)
      .addScaledVector(this._right, 0.2 * hip).addScaledVector(this._up, -0.17 * hip - 0.05);

    let anyHit = false, head = false;
    for (let p = 0; p < d.pellets; p++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
      this._dir.copy(this._fwd)
        .addScaledVector(this._right, Math.cos(a) * r)
        .addScaledVector(this._up, Math.sin(a) * r)
        .normalize();
      const hit = g.raycastShot(this._o, this._dir, d.range);
      const end = hit ? hit.point : this._o.clone().addScaledVector(this._dir, d.range);
      if (p < 3 || Math.random() < 0.4) g.effects.tracer(this._muz, end, d.id === 'shotgun' ? 0xffcf80 : 0xffe0a0);
      if (!hit) continue;
      if (hit.type === 'enemy') {
        const fall = 1 - d.falloff * Math.min(1, hit.dist / d.range);
        const dmg = d.damage * fall * (hit.head ? 2.2 : 1);
        hit.enemy.damage(dmg, hit.point, this._dir, hit.head);
        g.effects.sparkBurst(hit.point, 6, this._dir.clone().negate());
        anyHit = true;
        if (hit.head) head = true;
      } else {
        g.effects.hole(hit.point, hit.normal);
        g.effects.dustBurst(hit.point, hit.normal, 5);
        if (Math.random() < 0.35) g.effects.sparkBurst(hit.point, 3, hit.normal);
        if (p === 0) g.sfx.dirtImpact(hit.point);
      }
    }
    if (anyHit) { this.hits++; g.ui.hitmarker(head); g.sfx.hit(head); }

    // recuo
    this.bloomAcc = Math.min(0.06, this.bloomAcc + d.bloom);
    const recoilMul = this.adsT > 0.5 ? 0.7 : 1;
    g.player.kick(d.recoil * recoilMul, (Math.random() - 0.5) * d.recoil * 0.6);
    this.kickZ += 0.04 + d.recoil * 1.2;
    this.kickRot += 0.05 + d.recoil * 2.5;
    // clarão
    this.flash.visible = true;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar(d.id === 'shotgun' ? 1.6 : d.id === 'pistol' ? 0.8 : 1.1);
    this.flashT = 0.045;
    g.effects.flash(this._muz, d.id === 'shotgun' ? 40 : 22, 0.06);
    g.sfx.shot(d.id);
    g.enemies.alertAll();
  }

  animate(dt) {
    const g = this.game, p = g.player;
    const m = this.models[this.current];
    this.kickZ += -this.kickZ * Math.min(1, dt * 14);
    this.kickRot += -this.kickRot * Math.min(1, dt * 12);
    const mx = g.input.consumeSway();
    this.swayX += (-mx.x * 0.0006 - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (mx.y * 0.0006 - this.swayY) * Math.min(1, dt * 8);
    const a = this.adsT;
    const pos = this.holder.position;
    pos.lerpVectors(HIP, ADS, a);
    const bobAmt = (1 - a * 0.85);
    pos.x += Math.cos(p.bobT * 0.5) * 0.012 * p.speed01 * bobAmt + this.swayX * (1 - a);
    pos.y += Math.abs(Math.sin(p.bobT * 0.5)) * 0.012 * p.speed01 * bobAmt + this.swayY * (1 - a);
    pos.z += this.kickZ;
    let rx = this.kickRot, rz = 0, dy = 0;
    if (p.running) { rz = 0.35; rx -= 0.25; dy = -0.05; }
    if (this.reloading > 0) {
      const t = 1 - this.reloading / this.reloadTotal;
      const k = Math.sin(Math.min(1, t) * Math.PI);
      rx -= 0.5 * k; rz += 0.4 * k; dy -= 0.08 * k;
      m.magMesh.position.copy(m.magRest);
      m.magMesh.position.y -= 0.25 * Math.sin(Math.min(1, t * 1.25) * Math.PI);
    } else m.magMesh.position.copy(m.magRest);
    if (this.switching > 0) { const k = this.switching / 0.35; dy -= 0.3 * k; rx -= 0.6 * k; }
    pos.y += dy;
    this.holder.rotation.set(rx, 0, rz * (1 - a));
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
  }

  addAmmoAll(mags) {
    WEAPONS.forEach((w, i) => { this.state[i].reserve = Math.min(w.reserve * 2, this.state[i].reserve + w.mag * mags); });
  }

  refill() {
    WEAPONS.forEach((w, i) => { this.state[i].reserve = Math.max(this.state[i].reserve, w.reserve); });
  }
}
