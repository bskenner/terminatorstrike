// Ondas progressivas de inimigos.
export const TOTAL_WAVES = 10;

export class WaveManager {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.wave = 0;
    this.queue = [];
    this.spawnT = 0;
    this.intermission = 0;
    this.active = false;
    this.lastCountdown = -1;
    this.syncedRemaining = 0;
  }

  start(n) {
    const g = this.game;
    if (n > 1) g.network?.respawnForWave();
    this.wave = n;
    const robots = 2 + Math.floor(n * 1.5);
    const drones = n >= 2 ? 1 + Math.floor((n - 2) * 0.9) : 0;
    const dogs = n >= 2 ? Math.min(8, 2 + Math.floor((n - 2) * 0.8)) : 0;
    const sentries = n >= 4 ? Math.min(3, 1 + Math.floor((n - 4) / 3)) : 0;
    this.queue = [];
    for (let i = 0; i < robots; i++) this.queue.push('robot');
    for (let i = 0; i < drones; i++) this.queue.splice(Math.floor(Math.random() * (this.queue.length + 1)), 0, 'drone');
    let dogsLeft = dogs;
    while (dogsLeft > 0) {
      let pack = dogsLeft <= 4 ? dogsLeft : 2 + Math.floor(Math.random() * 3);
      if (dogsLeft - pack === 1) pack = dogsLeft - 2;
      const group = Array(pack).fill('dog');
      const at = Math.min(this.queue.length, 1 + Math.floor(Math.random() * Math.max(1, this.queue.length - 1)));
      this.queue.splice(at, 0, ...group);
      dogsLeft -= pack;
    }
    for (let i = 0; i < sentries; i++) {
      const at = Math.min(this.queue.length, 2 + Math.floor(Math.random() * Math.max(1, this.queue.length - 1)));
      this.queue.splice(at, 0, 'sentry');
    }
    // a primeira onda começa sempre com um robô
    if (this.queue[0] === 'drone') { const k = this.queue.indexOf('robot'); [this.queue[0], this.queue[k]] = [this.queue[k], this.queue[0]]; }
    this.total = this.queue.length;
    this.maxAlive = Math.min(12, 3 + n);
    this.spawnT = 1.5;
    this.active = true;
    g.ui.showMessage(`Onda ${n}`, 2.2, '');
    const composition = [
      `${robots} robôs`,
      ...(drones ? [`${drones} drones`] : []),
      ...(dogs ? [`${dogs} cães-robôs`] : []),
      ...(sentries ? [`${sentries} sentinelas móveis`] : []),
    ].join(' · ');
    g.ui.showSub(n === 1 ? 'Robôs se aproximando pelo norte' : composition, 3.2);
    g.sfx.waveStart();
  }

  get remaining() {
    if (this.game.network?.isClient && this.game.network.inMatch) return this.syncedRemaining;
    return this.queue.length + this.game.enemies.aliveCount;
  }

  update(dt) {
    const g = this.game;
    if (this.intermission > 0) {
      this.intermission -= dt;
      const c = Math.ceil(this.intermission);
      if (c !== this.lastCountdown && c > 0 && c <= 5) {
        this.lastCountdown = c;
        g.ui.showSub(`Próxima onda em ${c}...`, 1.05);
      }
      if (this.intermission <= 0) this.start(this.wave + 1);
      return;
    }
    if (!this.active) return;
    this.spawnT -= dt;
    if (this.queue.length && this.spawnT <= 0 && g.enemies.aliveCount < this.maxAlive) {
      const kind = this.queue.shift();
      g.enemies.spawn(kind, this.pickSpawn(), this.wave);
      this.spawnT = Math.max(0.7, 2.4 - this.wave * 0.15) * (0.7 + Math.random() * 0.6);
    }
    if (!this.queue.length && g.enemies.aliveCount === 0) this.complete();
  }

  pickSpawn() {
    const g = this.game, p = (g.getNearestLivingPlayer(g.player.pos) || g.player).pos;
    const pts = g.world.spawnPoints.filter((s) => s.distanceTo(p) > 28);
    const list = pts.length ? pts : g.world.spawnPoints;
    const s = list[Math.floor(Math.random() * list.length)].clone();
    s.x += (Math.random() - 0.5) * 1.2;
    s.z += (Math.random() - 0.5) * 1.2;
    return s;
  }

  complete() {
    const g = this.game;
    this.active = false;
    const bonus = 250 * this.wave;
    g.addScore(bonus);
    if (this.wave >= TOTAL_WAVES) {
      g.onVictory();
      return;
    }
    g.weapons.refill();
    g.player.heal(25);
    for (const remote of g.network?.remotePlayers.values() || []) remote.heal(25);
    g.ui.showMessage('Onda concluída', 3, 'ok');
    g.ui.showSub(`Bônus +${bonus} · munição reabastecida · +25 de vida`, 3);
    g.sfx.waveClear();
    this.intermission = 8;
    this.lastCountdown = -1;
  }
}
