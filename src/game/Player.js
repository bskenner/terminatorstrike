// Jogador em primeira pessoa: movimento, pulo, colisão e câmera.
import * as THREE from 'three';

const WALK = 5.0, RUN = 8.2, ADS_SPEED = 3.0, JUMP = 6.2, GRAVITY = 18, STEP = 0.45;

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.radius = 0.35;
    this.height = 1.75;
    this.eye = 1.62;
    this.crouched = false;
    this.maxHealth = 100;
    this._wish = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.pos.copy(this.game.world.playerSpawn);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.punchPitch = 0;
    this.punchYaw = 0;
    this.health = this.maxHealth;
    this.alive = true;
    this.onGround = true;
    this.bobT = 0;
    this.bob = 0;
    this.speed01 = 0;
    this.running = false;
    this.height = 1.75;
    this.eye = 1.62;
    this.crouched = false;
  }

  respawn(position = this.game.world.playerSpawn) {
    this.reset();
    this.pos.copy(position);
    this.updateCamera();
  }

  get eyePos() {
    return this._eye || (this._eye = new THREE.Vector3());
  }

  look(dx, dy) {
    const scoped = this.game.weapons.def.id === 'sniper' && this.game.weapons.scopeActive;
    const adsScale = this.game.weapons.ads && !scoped ? 0.55 : 1;
    const s = this.game.settings.sensitivity * 0.0022 * adsScale * this.game.weapons.lookSensitivityMultiplier();
    this.yaw -= dx * s;
    this.pitch -= dy * s;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
  }

  kick(pitch, yaw) {
    this.punchPitch += pitch;
    this.punchYaw += yaw;
    // parte do recuo fica (sobe a mira levemente), parte se recupera
    this.pitch = Math.min(1.5, this.pitch + pitch * 0.35);
  }

  update(dt) {
    const g = this.game, inp = g.input;
    const world = g.world;
    const wantsCrouch = inp.key('ControlLeft') || inp.key('ControlRight') || inp.key('KeyC');
    if (wantsCrouch) this.crouched = true;
    else if (!this.crouched || world.canOccupy(this.pos, this.radius, 1.75)) this.crouched = false;
    const postureT = Math.min(1, dt * 10);
    const targetHeight = this.crouched ? 1.15 : 1.75;
    const targetEye = this.crouched ? 1.02 : 1.62;
    this.height += (targetHeight - this.height) * postureT;
    this.eye += (targetEye - this.eye) * postureT;

    // direção desejada
    let fx = 0, fz = 0;
    if (inp.key('KeyW') || inp.key('ArrowUp')) fz -= 1;
    if (inp.key('KeyS') || inp.key('ArrowDown')) fz += 1;
    if (inp.key('KeyA') || inp.key('ArrowLeft')) fx -= 1;
    if (inp.key('KeyD') || inp.key('ArrowRight')) fx += 1;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const w = this._wish.set(fx * cos + fz * sin, 0, -fx * sin + fz * cos);
    const moving = w.lengthSq() > 0;
    if (moving) w.normalize();
    const ads = g.weapons.ads;
    this.running = moving && (inp.key('ShiftLeft') || inp.key('ShiftRight')) && !ads && !this.crouched && fz < 0;
    const speed = this.crouched ? WALK * 0.5 : ads ? ADS_SPEED : this.running ? RUN : WALK;
    const accel = this.onGround ? 14 : 3;
    const k = Math.min(1, accel * dt);
    this.vel.x += (w.x * speed - this.vel.x) * k;
    this.vel.z += (w.z * speed - this.vel.z) * k;

    if (this.onGround && inp.key('Space')) {
      this.vel.y = JUMP;
      this.onGround = false;
    }
    this.vel.y -= GRAVITY * dt;

    // movimento horizontal + colisão
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    world.resolveCircle(this.pos, this.radius, this.pos.y + STEP, this.pos.y + this.height);
    // degraus / topo de caixas
    const gy = world.groundAt(this.pos.x, this.pos.z, this.radius, this.pos.y + STEP);
    // movimento vertical
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= gy) {
      if (this.vel.y < -12) g.sfx.land();
      this.pos.y = gy;
      this.vel.y = 0;
      this.onGround = true;
    } else if (this.pos.y > gy + 0.05) {
      this.onGround = false;
    }

    // balanço da câmera ao andar
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.speed01 = Math.min(1, hs / RUN);
    if (this.onGround && hs > 0.5) {
      this.bobT += dt * hs * 1.6;
      const prev = this.bob;
      this.bob = Math.sin(this.bobT) * 0.045 * Math.min(1, hs / WALK);
      if (prev > -0.03 && this.bob <= -0.03) g.sfx.step(this.running);
    } else {
      this.bob *= 0.85;
    }

    // recuperação do recuo
    const rec = Math.min(1, dt * 9);
    this.punchPitch -= this.punchPitch * rec;
    this.punchYaw -= this.punchYaw * rec;

    this.updateCamera();
  }

  updateCamera() {
    const cam = this.game.camera;
    cam.position.set(this.pos.x, this.pos.y + this.eye + this.bob, this.pos.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + this.punchPitch, this.yaw + this.punchYaw, 0);
    this.eyePos.copy(cam.position);
  }

  damage(amount, from) {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    this.game.ui.damageFlash(Math.min(1, amount / 20));
    this.game.sfx.hurt();
    this.punchPitch += (Math.random() - 0.3) * 0.03;
    this.punchYaw += (Math.random() - 0.5) * 0.03;
    if (from) this.game.ui.damageFrom(from);
    if (this.health <= 0) {
      this.alive = false;
      this.game.onPlayerDeath();
    }
  }

  heal(n) {
    this.health = Math.min(this.maxHealth, this.health + n);
  }
}
