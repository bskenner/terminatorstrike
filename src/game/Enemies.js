// Inimigos: robôs de combate terrestres e drones. Barra de vida visível,
// faíscas ao serem atingidos e "desativação" (sem violência gráfica).
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _t = new THREE.Vector3();

class HealthBar {
  constructor(parent, y, width = 1.0) {
    this.group = new THREE.Group();
    this.group.position.y = y;
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.06, 0.14), new THREE.MeshBasicMaterial({ color: 0x0a0f0f, transparent: true, opacity: 0.75, depthWrite: false }));
    const fgGeo = new THREE.PlaneGeometry(width, 0.08);
    fgGeo.translate(width / 2, 0, 0);
    this.fg = new THREE.Mesh(fgGeo, new THREE.MeshBasicMaterial({ color: 0x7dff6a, transparent: true, depthWrite: false, fog: false }));
    this.fg.position.set(-width / 2, 0, 0.02);
    bg.material.fog = false;
    bg.renderOrder = 10; this.fg.renderOrder = 11;
    this.group.add(bg, this.fg);
    parent.add(this.group);
  }
  set(ratio, camera) {
    ratio = Math.max(0, Math.min(1, ratio));
    this.fg.scale.x = Math.max(0.001, ratio);
    this.fg.material.color.setHex(ratio > 0.6 ? 0x7dff6a : ratio > 0.3 ? 0xffb627 : 0xff4b3a);
    this.group.quaternion.copy(camera.quaternion);
    // compensa rotação do pai
    if (this.group.parent) {
      this.group.parent.getWorldQuaternion(_q);
      this.group.quaternion.premultiply(_q.invert());
    }
  }
}
const _q = new THREE.Quaternion();

const sharedMats = {
  armor: new THREE.MeshStandardMaterial({ color: 0x9aa39e, roughness: 0.5, metalness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x40484b, roughness: 0.6, metalness: 0.3 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xc8501e, roughness: 0.5, metalness: 0.3 }),
  rotor: new THREE.MeshBasicMaterial({ color: 0x99a0a0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
};

class Enemy {
  constructor(game, kind, pos, wave) {
    this.game = game;
    this.kind = kind;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.alive = true;
    this.dead = false;
    this.deadT = 0;
    this.flashT = 0;
    this.losT = Math.random() * 0.3;
    this.los = false;
    this.fireT = 1 + Math.random() * 1.5;
    this.alerted = false;
    this.wave = wave;
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }

  flashMaterials(on) {
    for (const m of this.flashMats) m.emissive.setHex(on ? 0xffffff : 0x000000), (m.emissiveIntensity = on ? 0.9 : 1);
  }

  damage(amount, point, dir, head) {
    if (!this.alive) return;
    this.hp -= amount;
    this.flashT = 0.08;
    this.flashMaterials(true);
    this.alerted = true;
    if (this.hp <= 0) this.die(head);
  }

  remove() {
    this.game.scene.remove(this.mesh);
    this.mesh.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry) o.geometry.dispose();
      if (o.material && this.ownMats.includes(o.material)) o.material.dispose();
    });
  }

  tickFlash(dt) {
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.flashMaterials(false);
    }
  }
}

export class Robot extends Enemy {
  constructor(game, pos, wave) {
    super(game, 'robot', pos, wave);
    this.maxHp = this.hp = Math.round(100 * (1 + 0.12 * (wave - 1)));
    this.speed = Math.min(4.3, 2.5 + 0.13 * wave) * (0.9 + Math.random() * 0.2);
    this.dmg = 7 + wave * 0.6;
    this.fireInterval = Math.max(0.8, 1.6 - wave * 0.06);
    this.accuracy = Math.max(0.015, 0.05 - wave * 0.003);
    this.radius = 0.5;
    this.meleeT = 0;
    this.walkT = Math.random() * 10;
    this.target = new THREE.Vector3();
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 2;
    this.build();
  }

  build() {
    const g = this.mesh;
    const body = sharedMats.armor.clone();
    const dark = sharedMats.dark.clone();
    this.visorMat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
    this.ownMats = [body, dark, this.visorMat];
    this.flashMats = [body, dark];
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const add = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    this.rig = new THREE.Group();
    g.add(this.rig);
    // pernas
    this.legL = new THREE.Group(); this.legL.position.set(-0.22, 0.95, 0); this.rig.add(this.legL);
    this.legR = new THREE.Group(); this.legR.position.set(0.22, 0.95, 0); this.rig.add(this.legR);
    for (const leg of [this.legL, this.legR]) {
      add(B(0.2, 0.5, 0.24), dark, 0, -0.25, 0, leg);
      add(B(0.18, 0.45, 0.2), body, 0, -0.68, 0.02, leg);
      add(B(0.24, 0.08, 0.36), dark, 0, -0.91, -0.05, leg);
    }
    // tronco
    this.torso = new THREE.Group(); this.torso.position.y = 1.0; this.rig.add(this.torso);
    add(B(0.36, 0.25, 0.3), dark, 0, 0.1, 0, this.torso);
    add(B(0.72, 0.55, 0.45), body, 0, 0.5, 0, this.torso);
    add(B(0.74, 0.08, 0.47), sharedMats.stripe, 0, 0.42, 0, this.torso);
    add(B(0.3, 0.2, 0.1), dark, 0, 0.55, 0.26, this.torso); // mochila
    // cabeça
    this.head = new THREE.Group(); this.head.position.y = 0.92; this.torso.add(this.head);
    add(B(0.36, 0.3, 0.36), body, 0, 0, 0, this.head);
    add(B(0.3, 0.07, 0.05), this.visorMat, 0, 0.02, -0.19, this.head);
    add(B(0.03, 0.2, 0.03), dark, 0.13, 0.22, 0.05, this.head);
    // braços: canhão no direito
    this.armR = new THREE.Group(); this.armR.position.set(0.48, 0.7, 0); this.torso.add(this.armR);
    add(B(0.18, 0.18, 0.2), dark, 0, 0, 0, this.armR);
    add(B(0.16, 0.16, 0.5), body, 0, -0.08, -0.25, this.armR);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateX(Math.PI / 2), dark);
    barrel.position.set(0, -0.08, -0.6); this.armR.add(barrel);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, -0.08, -0.76); this.armR.add(this.muzzle);
    this.armL = new THREE.Group(); this.armL.position.set(-0.48, 0.7, 0); this.torso.add(this.armL);
    add(B(0.18, 0.18, 0.2), dark, 0, 0, 0, this.armL);
    add(B(0.15, 0.5, 0.15), body, 0, -0.3, 0, this.armL);
    this.bar = new HealthBar(g, 2.35, 0.9);
  }

  hitTest(o, d, maxDist) {
    // cabeça (esfera) e corpo (caixa alinhada)
    const hx = this.pos.x, hz = this.pos.z;
    let best = null;
    const hc = _v.set(hx, this.pos.y + 1.92, hz);
    const th = raySphere(o, d, hc, 0.26);
    if (th !== null && th < maxDist) best = { dist: th, head: true };
    const tb = rayBox(o, d, hx - 0.42, this.pos.y + 0.05, hz - 0.42, hx + 0.42, this.pos.y + 1.78, hz + 0.42);
    if (tb !== null && tb < maxDist && (!best || tb < best.dist)) best = { dist: tb, head: false };
    return best;
  }

  die(head) {
    this.alive = false;
    this.dead = true;
    this.deadT = 0;
    this.visorMat.color.setHex(0x221010);
    this.bar.group.visible = false;
    const g = this.game;
    const c = _v.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    g.effects.sparkBurst(c, 40, null, 0xffc060);
    g.effects.energyBurst(c, 25, 0x6ff3d6);
    g.effects.flash(c, 30, 0.25, 0x88fff0, 12);
    g.effects.ring(this.pos);
    g.effects.puff(c, 1.6, 1.8, 0x444444);
    g.sfx.explode(this.pos);
    this.fallDir = Math.random() < 0.5 ? 1 : -1;
    g.onEnemyKilled(this, head);
  }

  update(dt) {
    const g = this.game, p = g.getNearestLivingPlayer(this.pos) || g.player;
    if (this.dead) {
      this.tickFlash(dt);
      this.deadT += dt;
      const t = Math.min(1, this.deadT / 0.7);
      this.rig.rotation.x = -t * t * 1.45;
      this.rig.position.y = t * 0.15;
      if (this.deadT < 2.5 && Math.random() < dt * 8) g.effects.sparkBurst(_v.set(this.pos.x, 0.6, this.pos.z), 3, null, 0x88fff0);
      if (this.deadT < 3 && Math.random() < dt * 3) g.effects.puff(_v.set(this.pos.x, 0.8, this.pos.z), 1.0, 1.4, 0x3a3a3a);
      if (this.deadT > 4) this.mesh.position.y = -(this.deadT - 4) * 0.8;
      return this.deadT < 5.5;
    }
    this.tickFlash(dt);

    const eye = _v2.set(this.pos.x, 1.7, this.pos.z);
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.2 + Math.random() * 0.15;
      this.los = !g.world.segmentBlocked(eye, p.eyePos);
      if (this.los) this.alerted = true;
    }
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    let mx = 0, mz = 0, face = Math.atan2(-dx, -dz);
    const fireRange = 26;

    if (dist < 1.8 && p.alive && Math.abs(p.pos.y - this.pos.y) < 1.5) {
      // ataque corpo a corpo
      this.meleeT -= dt;
      if (this.meleeT <= 0) {
        this.meleeT = 1.0;
        p.damage(10 + this.wave, this.pos);
        g.effects.sparkBurst(_v.set(p.pos.x, p.pos.y + 1.2, p.pos.z), 10);
        g.sfx.melee(this.pos);
        this.armL.rotation.x = -1.4;
      }
    } else {
      if (this.los && dist < fireRange) {
        // em alcance: avança devagar e faz movimentos laterais
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafe *= -1; this.strafeT = 1.5 + Math.random() * 2; }
        const nx = dx / dist, nz = dz / dist;
        const approach = dist > 9 ? 0.6 : dist < 5 ? -0.3 : 0;
        mx = nx * approach + -nz * this.strafe * 0.5;
        mz = nz * approach + nx * this.strafe * 0.5;
        // não andar para dentro de obstáculos
        _t.set(this.pos.x + mx * 1.5, 0, this.pos.z + mz * 1.5);
        if (!g.world.isWalkable(g.world.colOf(_t.x), g.world.rowOf(_t.z))) { mx = nx * approach; mz = nz * approach; this.strafe *= -1; }
        this.fireT -= dt;
        if (this.fireT <= 0 && p.alive) {
          this.fireT = this.fireInterval * (0.8 + Math.random() * 0.5);
          this.shoot();
        }
      } else {
        // procurar o jogador pelo mapa
        let tx, tz;
        if (g.world.gridLineWalkable(this.pos, p.pos, 0.55)) { tx = p.pos.x; tz = p.pos.z; }
        else if (g.world.flowTargetFrom(this.pos, this.target)) { tx = this.target.x; tz = this.target.z; }
        else { tx = p.pos.x; tz = p.pos.z; }
        const ddx = tx - this.pos.x, ddz = tz - this.pos.z, dl = Math.hypot(ddx, ddz) || 1;
        mx = ddx / dl; mz = ddz / dl;
        if (!this.los) face = Math.atan2(-mx, -mz);
        this.fireT = Math.max(this.fireT, 0.4);
      }
    }
    const sp = this.speed;
    this.vel.x += (mx * sp - this.vel.x) * Math.min(1, dt * 6);
    this.vel.z += (mz * sp - this.vel.z) * Math.min(1, dt * 6);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    g.world.resolveCircle(this.pos, this.radius, 0.05, 2.0);
    // não atravessar o jogador
    const pdx = this.pos.x - p.pos.x, pdz = this.pos.z - p.pos.z, pd = Math.hypot(pdx, pdz);
    const minD = this.radius + p.radius;
    if (pd < minD && pd > 1e-4 && p.pos.y < 1.5) { this.pos.x += (pdx / pd) * (minD - pd); this.pos.z += (pdz / pd) * (minD - pd); }

    // animação
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.walkT += dt * hs * 3.2;
    const sw = Math.sin(this.walkT) * 0.6 * Math.min(1, hs / 2);
    this.legL.rotation.x = sw;
    this.legR.rotation.x = -sw;
    this.rig.position.y = Math.abs(Math.cos(this.walkT)) * 0.05 * Math.min(1, hs / 2);
    this.armL.rotation.x += (-sw * 0.5 - this.armL.rotation.x) * Math.min(1, dt * 6);
    this.armR.rotation.x += ((this.los ? 0 : 0.5) - this.armR.rotation.x) * Math.min(1, dt * 6);
    let dr = face - this.mesh.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.mesh.rotation.y += dr * Math.min(1, dt * 8);
    this.mesh.position.copy(this.pos);
    this.bar.set(this.hp / this.maxHp, g.camera);
    return true;
  }

  shoot() {
    const g = this.game, p = g.getNearestLivingPlayer(this.pos) || g.player;
    this.muzzle.getWorldPosition(_v);
    const target = _t.set(p.pos.x, p.pos.y + p.eye, p.pos.z);
    const dist = _v.distanceTo(target);
    // leva em conta a velocidade do jogador (parcialmente)
    target.addScaledVector(p.vel, dist / 30 * 0.5);
    const dir = target.sub(_v).normalize();
    dir.x += (Math.random() - 0.5) * this.accuracy * 2;
    dir.y += (Math.random() - 0.5) * this.accuracy * 1.5;
    dir.z += (Math.random() - 0.5) * this.accuracy * 2;
    dir.normalize();
    g.enemies.spawnBolt(_v, dir, 30, this.dmg, 0xff5030, this.pos);
    g.effects.flash(_v, 14, 0.08, 0xff5030, 6);
    g.sfx.enemyShot(this.pos, false);
    this.armR.rotation.x = -0.25;
  }
}

export class Drone extends Enemy {
  constructor(game, pos, wave) {
    super(game, 'drone', pos, wave);
    this.maxHp = this.hp = Math.round(60 * (1 + 0.1 * (wave - 1)));
    this.speed = Math.min(7.5, 4.5 + 0.2 * wave);
    this.dmg = 5 + wave * 0.5;
    this.fireInterval = Math.max(1.0, 2.0 - wave * 0.07);
    this.accuracy = Math.max(0.02, 0.06 - wave * 0.003);
    this.altitude = 3.6 + Math.random() * 2.8;
    this.keep = 7 + Math.random() * 5;
    this.orbit = Math.random() < 0.5 ? 1 : -1;
    this.t = Math.random() * 10;
    this.pos.y = 7;
    this.vy = 0;
    this.build();
  }

  build() {
    const g = this.mesh;
    const body = sharedMats.armor.clone();
    const dark = sharedMats.dark.clone();
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
    this.ownMats = [body, dark, this.eyeMat];
    this.flashMats = [body, dark];
    this.rig = new THREE.Group();
    g.add(this.rig);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), body);
    core.scale.y = 0.55; core.castShadow = true; this.rig.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 20), sharedMats.stripe);
    ring.rotation.x = Math.PI / 2; this.rig.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.eyeMat);
    eye.position.set(0, -0.05, -0.4); this.rig.add(eye);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8).rotateX(Math.PI / 2), dark);
    gun.position.set(0, -0.25, -0.2); this.rig.add(gun);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, -0.25, -0.42); this.rig.add(this.muzzle);
    this.rotors = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const ax = Math.cos(a) * 0.62, az = Math.sin(a) * 0.62;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), dark);
      arm.position.set(ax / 2, 0.02, az / 2); arm.rotation.y = -a; this.rig.add(arm);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 8), dark);
      pod.position.set(ax, 0.05, az); this.rig.add(pod);
      const rotor = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16), sharedMats.rotor);
      rotor.rotation.x = -Math.PI / 2; rotor.position.set(ax, 0.11, az); this.rig.add(rotor);
      this.rotors.push(rotor);
    }
    this.light = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0x6ff3d6 }));
    this.light.position.set(0, 0.25, 0); this.rig.add(this.light);
    this.ownMats.push(this.light.material);
    this.bar = new HealthBar(g, 0.75, 0.8);
  }

  hitTest(o, d, maxDist) {
    const t = raySphere(o, d, this.pos, 0.6);
    return t !== null && t < maxDist ? { dist: t, head: false } : null;
  }

  die() {
    this.alive = false;
    this.dead = true;
    this.deadT = 0;
    this.eyeMat.color.setHex(0x220a08);
    this.bar.group.visible = false;
    this.spin = (Math.random() - 0.5) * 10;
    const g = this.game;
    g.effects.sparkBurst(this.pos, 30, null, 0xffc060);
    g.effects.energyBurst(this.pos, 18, 0x6ff3d6);
    g.effects.flash(this.pos, 24, 0.2, 0x88fff0, 10);
    g.sfx.explode(this.pos);
    g.onEnemyKilled(this, false);
  }

  update(dt) {
    const g = this.game, p = g.getNearestLivingPlayer(this.pos) || g.player;
    this.t += dt;
    if (this.dead) {
      this.tickFlash(dt);
      this.deadT += dt;
      if (this.pos.y > 0.35) {
        this.vy -= 14 * dt;
        this.pos.y = Math.max(0.35, this.pos.y + this.vy * dt);
        this.rig.rotation.y += this.spin * dt;
        this.rig.rotation.z += dt * 2;
        if (Math.random() < dt * 20) g.effects.puff(this.pos, 0.6, 0.8, 0x333333, 0.3);
        if (this.pos.y <= 0.35) {
          g.effects.sparkBurst(this.pos, 24, null, 0xffb040);
          g.effects.dustBurst(this.pos, new THREE.Vector3(0, 1, 0), 16);
          g.effects.ring(this.pos);
          g.sfx.metalImpact(this.pos);
        }
      }
      this.mesh.position.copy(this.pos);
      if (this.deadT > 3) this.mesh.position.y -= (this.deadT - 3) * 0.6;
      return this.deadT < 4.2;
    }
    this.tickFlash(dt);
    for (const r of this.rotors) r.rotation.z += dt * 40;

    const tgt = _t.set(p.pos.x, p.pos.y + p.eye, p.pos.z);
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.2 + Math.random() * 0.15;
      this.los = !g.world.segmentBlocked(this.pos, p.eyePos);
    }
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    // ponto desejado: em órbita ao redor do jogador
    const nx = dx / dist, nz = dz / dist;
    const want = _v.set(
      p.pos.x + nx * this.keep + -nz * this.orbit * 3,
      Math.min(7.5, this.altitude + Math.sin(this.t * 1.3) * 0.4),
      p.pos.z + nz * this.keep + nx * this.orbit * 3);
    const ddx = want.x - this.pos.x, ddy = want.y - this.pos.y, ddz = want.z - this.pos.z;
    const dl = Math.hypot(ddx, ddy, ddz) || 1;
    const sp = Math.min(this.speed, dl * 1.2);
    this.vel.x += ((ddx / dl) * sp - this.vel.x) * Math.min(1, dt * 2);
    this.vel.y += ((ddy / dl) * sp - this.vel.y) * Math.min(1, dt * 2);
    this.vel.z += ((ddz / dl) * sp - this.vel.z) * Math.min(1, dt * 2);
    // separação entre drones
    for (const e of g.enemies.list) {
      if (e === this || e.kind !== 'drone' || !e.alive) continue;
      const sx = this.pos.x - e.pos.x, sz = this.pos.z - e.pos.z, sd = Math.hypot(sx, sz);
      if (sd < 2.5 && sd > 0.01) { this.vel.x += (sx / sd) * dt * 6; this.vel.z += (sz / sd) * dt * 6; }
    }
    this.pos.addScaledVector(this.vel, dt);
    // altura limitada e limites do mapa
    this.pos.y = Math.max(3.2, Math.min(7.5, this.pos.y));
    const lim = 47;
    this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
    this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));

    this.mesh.position.copy(this.pos);
    this.mesh.position.y += Math.sin(this.t * 3) * 0.06;
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.rig.rotation.x = -this.vel.z * 0.03 * Math.cos(this.mesh.rotation.y) - this.vel.x * 0.03 * Math.sin(this.mesh.rotation.y);
    this.light.material.color.setHex(Math.sin(this.t * 8) > 0 ? 0x6ff3d6 : 0x113333);

    this.fireT -= dt;
    if (this.los && Math.hypot(dist, this.pos.y - tgt.y) < 34 && this.fireT <= 0 && p.alive) {
      this.fireT = this.fireInterval * (0.8 + Math.random() * 0.5);
      this.muzzle.getWorldPosition(_v2);
      const dir = tgt.clone().sub(_v2).normalize();
      dir.x += (Math.random() - 0.5) * this.accuracy * 2;
      dir.y += (Math.random() - 0.5) * this.accuracy * 2;
      dir.z += (Math.random() - 0.5) * this.accuracy * 2;
      dir.normalize();
      g.enemies.spawnBolt(_v2, dir, 34, this.dmg, 0xff2a8a, this.pos);
      g.sfx.enemyShot(this.pos, true);
    }
    if (!this.los) this.fireT = Math.max(this.fireT, 0.5);
    this.bar.set(this.hp / this.maxHp, g.camera);
    return true;
  }
}

function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : null;
}

function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = -Infinity, tmax = Infinity;
  const ax = [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]];
  for (const [oo, dd, a, b] of ax) {
    if (Math.abs(dd) < 1e-9) { if (oo < a || oo > b) return null; continue; }
    let t1 = (a - oo) / dd, t2 = (b - oo) / dd;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : null;
}

export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.bolts = [];
    this.boltPool = [];
    this.flowT = 0;
    this.boltGeo = new THREE.CapsuleGeometry(0.06, 0.5, 4, 8).rotateX(Math.PI / 2);
    this.pickups = [];
  }

  get aliveCount() { let n = 0; for (const e of this.list) if (e.alive) n++; return n; }

  spawn(kind, pos, wave) {
    const e = kind === 'drone' ? new Drone(this.game, pos, wave) : new Robot(this.game, pos, wave);
    e.netId = this.game.network?.nextEntityId?.() ?? this.list.length + 1;
    this.list.push(e);
    this.game.effects.energyBurst(_v.set(pos.x, 1, pos.z), 20, 0xff5030);
    return e;
  }

  alertAll() { for (const e of this.list) e.alerted = true; }

  spawnBolt(pos, dir, speed, dmg, color, ownerPos) {
    let b = this.boltPool.pop();
    if (!b) {
      const m = new THREE.Mesh(this.boltGeo, new THREE.MeshBasicMaterial({ color }));
      b = { mesh: m, vel: new THREE.Vector3(), life: 0, dmg: 0 };
    }
    b.mesh.material.color.setHex(color);
    b.mesh.position.copy(pos);
    b.vel.copy(dir).multiplyScalar(speed);
    b.mesh.lookAt(_v.copy(pos).add(dir));
    b.life = 3;
    b.dmg = dmg;
    b.from = ownerPos.clone();
    this.game.scene.add(b.mesh);
    this.bolts.push(b);
  }

  raycast(o, d, maxDist) {
    let best = null;
    for (const e of this.list) {
      if (!e.alive) continue;
      const h = e.hitTest(o, d, best ? best.dist : maxDist);
      if (h) best = { ...h, enemy: e };
    }
    return best;
  }

  update(dt) {
    const g = this.game, p = g.getNearestLivingPlayer(g.player.pos) || g.player, w = g.world;
    this.flowT -= dt;
    if (this.flowT <= 0) {
      this.flowT = 0.4;
      w.computeFlow(w.colOf(p.pos.x), w.rowOf(p.pos.z));
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.update(dt)) { e.remove(); this.list.splice(i, 1); }
    }
    // separação entre robôs
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i];
      if (a.kind !== 'robot' || !a.alive) continue;
      for (let j = i + 1; j < this.list.length; j++) {
        const b = this.list[j];
        if (b.kind !== 'robot' || !b.alive) continue;
        const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz), m = 1.0;
        if (d < m && d > 1e-4) {
          const push = (m - d) / 2;
          a.pos.x += (dx / d) * push; a.pos.z += (dz / d) * push;
          b.pos.x -= (dx / d) * push; b.pos.z -= (dz / d) * push;
        }
      }
    }
    // projéteis inimigos
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const prev = _v2.copy(b.mesh.position);
      b.mesh.position.addScaledVector(b.vel, dt);
      const np = b.mesh.position;
      let done = b.life <= 0;
      // acerto no jogador: distância do segmento ao "eixo" do jogador
      if (!done) {
        for (const target of g.getPlayers()) {
          if (!target.alive) continue;
          const pe = target.pos;
          const cy = Math.max(pe.y + 0.25, Math.min(pe.y + target.height - 0.08, np.y));
          const ddx = np.x - pe.x, ddy = np.y - cy, ddz = np.z - pe.z;
          const mx = (prev.x + np.x) / 2 - pe.x, mz = (prev.z + np.z) / 2 - pe.z;
          if (ddx * ddx + ddy * ddy + ddz * ddz < 0.36 || (mx * mx + mz * mz < 0.3 && Math.abs(ddy) < Math.min(0.6, target.height * 0.5))) {
            target.damage(b.dmg, b.from);
            g.effects.energyBurst(np, 10, 0xff6040);
            done = true;
            break;
          }
        }
      }
      if (!done) {
        // colisão com o cenário
        const dir = _t.copy(b.vel).normalize();
        const hit = w.raycast(prev, dir, prev.distanceTo(np) + 0.01);
        if (hit) {
          np.copy(prev).addScaledVector(dir, hit.dist);
          g.effects.energyBurst(np, 8, 0xff6040);
          g.effects.dustBurst(np, hit.normal, 4);
          done = true;
        }
      }
      if (done) {
        g.scene.remove(b.mesh);
        this.boltPool.push(b);
        this.bolts.splice(i, 1);
      }
    }
    this.updatePickups(dt);
  }

  // ---------- itens deixados pelos inimigos ----------
  dropPickup(pos) {
    const r = Math.random();
    if (r > 0.3) return;
    const type = r < 0.14 ? 'health' : 'ammo';
    const grp = new THREE.Group();
    const color = type === 'health' ? 0x7dff6a : 0xffb627;
    const boxM = new THREE.MeshStandardMaterial({ color: 0x222a2a, roughness: 0.5, metalness: 0.5, emissive: color, emissiveIntensity: 0.25 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.36), boxM);
    grp.add(box);
    const markM = new THREE.MeshBasicMaterial({ color });
    if (type === 'health') {
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.38), markM));
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.38), markM).translateZ(0));
      grp.children[2].rotation.x = 0;
    } else {
      for (let i = 0; i < 3; i++) grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.38), markM).translateX(-0.12 + i * 0.12));
    }
    const p = new THREE.Vector3(pos.x, 0.55, pos.z);
    // garante que o item fique em área livre
    const w = this.game.world;
    if (!w.isWalkable(w.colOf(p.x), w.rowOf(p.z))) return;
    grp.position.copy(p);
    this.game.scene.add(grp);
    this.pickups.push({ grp, type, life: 30, t: 0 });
  }

  updatePickups(dt) {
    const g = this.game;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt; k.life -= dt;
      k.grp.rotation.y += dt * 2;
      k.grp.position.y = 0.55 + Math.sin(k.t * 3) * 0.1;
      let take = false;
      for (const player of g.getPlayers()) {
        const d = Math.hypot(k.grp.position.x - player.pos.x, k.grp.position.z - player.pos.z);
        if (d >= 1.4 || !player.alive || Math.abs(player.pos.y) >= 1.6) continue;
        if (k.type === 'health' && player.health < player.maxHealth) {
          player.heal?.(30);
          if (player === g.player) g.ui.showMessage('+30 de vida', 1.2, 'ok');
          else g.network?.sendPickup(player.id, 'health');
          take = true;
          break;
        }
        if (k.type === 'ammo') {
          if (player === g.player) g.weapons.addAmmoAll(1);
          else g.network?.sendPickup(player.id, 'ammo');
          if (player === g.player) g.ui.showMessage('+ munição', 1.2, '');
          take = true;
          break;
        }
      }
      if (take) g.sfx.pickup();
      if (take || k.life <= 0) {
        g.scene.remove(k.grp);
        this.pickups.splice(i, 1);
      }
    }
  }

  clear() {
    for (const e of this.list) e.remove();
    this.list.length = 0;
    for (const b of this.bolts) { this.game.scene.remove(b.mesh); this.boltPool.push(b); }
    this.bolts.length = 0;
    for (const k of this.pickups) this.game.scene.remove(k.grp);
    this.pickups.length = 0;
    this.game.world.flowTarget = -1;
  }
}
