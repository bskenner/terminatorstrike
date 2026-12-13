// Interface (HUD e telas) em pt-BR.
import { WEAPONS } from './Weapons.js';
import { TOTAL_WAVES } from './Waves.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      hud: $('hud'), menu: $('menu'), lobby: $('lobby'), pause: $('pause'), gameover: $('gameover'), victory: $('victory'),
      wave: $('wave-num'), waveTotal: $('wave-total'), enemies: $('enemies-left'), score: $('score'),
      health: $('health-num'), healthBar: $('health-bar'), healthPanel: $('health-panel'),
      weapon: $('weapon-name'), ammo: $('ammo'), mag: $('ammo-mag'), res: $('ammo-res'), slots: $('slots'),
      reloadWrap: $('reload-wrap'), reloadBar: $('reload-bar'),
      fuelWrap: $('fuel-wrap'), fuelBar: $('fuel-bar'), fuelStatus: $('fuel-status'), heatBar: $('heat-bar'), heatLabel: $('heat-label'),
      scope: $('sniper-scope'), scopeReticle: $('scope-reticle'), scopeZoom: $('scope-zoom'), scopeBreath: $('scope-breath'),
      msg: $('message'), sub: $('submessage'), cross: $('crosshair'), hit: $('hitmarker'), vig: $('vignette'),
      radar: $('radar'), lockHint: $('lock-hint'), pauseMsg: $('pause-msg'),
      coopRoster: $('coop-roster'), coopRosterItems: $('coop-roster-items'),
      goStats: $('go-stats'), vicStats: $('vic-stats'), best: $('best'), deviceNote: $('device-note'),
    };
    this.el.waveTotal.textContent = `/${TOTAL_WAVES}`;
    const slotLabels = { pistol: 'PST', shotgun: 'SHG', smg: 'MTR', rifle: 'RFL', katana: 'KAT', sniper: 'SNP', flamer: 'CHM' };
    this.el.slots.innerHTML = WEAPONS.map((w, i) => `<span class="slot" data-i="${i}">${w.slot} ${slotLabels[w.id]}</span>`).join('');
    this.slotEls = [...this.el.slots.querySelectorAll('.slot')];
    this.radarCtx = this.el.radar.getContext('2d');
    this.msgT = 0; this.subT = 0; this.hitT = 0; this.vigT = 0;
    this.msgText = '';
    this.dmgDirs = [];
    this.cache = {};

    const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (touch) {
      this.el.deviceNote.classList.add('warn');
      this.el.deviceNote.innerHTML = '⚠ Parece que você está em um <b>celular ou tablet</b>. Este jogo precisa de <b>teclado e mouse</b> (ainda não há controles de toque). Para jogar, abra no computador.';
    }
    this.updateBest();
  }

  updateBest() {
    const best = this.game.best;
    this.el.best.textContent = best > 0 ? `Recorde: ${best} pontos` : '';
  }

  show(name) {
    for (const k of ['menu', 'lobby', 'pause', 'gameover', 'victory']) this.el[k].classList.toggle('hidden', k !== name);
    this.el.hud.classList.toggle('hidden', name === 'menu' || name === 'lobby');
  }

  set(key, el, value) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    el.textContent = value;
  }

  weaponChanged(ws) {
    const i = (ws || this.game.weapons).current;
    this.slotEls.forEach((s, k) => s.classList.toggle('active', k === i));
    this.el.weapon.textContent = WEAPONS[i].name;
  }

  update(dt) {
    const g = this.game, w = g.weapons, p = g.player;
    this.set('wave', this.el.wave, String(Math.max(1, g.waves.wave)));
    this.set('enemies', this.el.enemies, String(g.waves.remaining));
    this.set('score', this.el.score, String(g.score));
    const hp = Math.ceil(p.health);
    this.set('hp', this.el.health, String(hp));
    if (this.cache.hpw !== hp) {
      this.cache.hpw = hp;
      this.el.healthBar.style.width = `${(hp / p.maxHealth) * 100}%`;
      this.el.healthPanel.classList.toggle('low', hp <= 30);
    }
    const s = w.cur;
    const melee = w.def.melee === true;
    this.set('mag', this.el.mag, melee ? '—' : String(Math.floor(s.mag)));
    this.set('res', this.el.res, melee ? 'CORPO A CORPO' : String(Math.floor(s.reserve)));
    this.el.ammo.classList.toggle('melee', melee);
    this.el.mag.classList.toggle('empty', !melee && s.mag === 0);
    const flamer = w.def.id === 'flamer';
    this.el.fuelWrap.classList.toggle('on', flamer);
    if (flamer) {
      this.el.fuelBar.style.width = `${Math.max(0, Math.min(100, (s.mag / w.def.mag) * 100))}%`;
      this.el.heatBar.style.width = `${Math.max(0, Math.min(100, w.flameHeat * 100))}%`;
      this.el.fuelStatus.textContent = w.flameOverheated ? 'SUPER AQUECIDO' : 'COMBUSTÍVEL';
      this.el.fuelStatus.classList.toggle('hot', w.flameOverheated);
      this.el.heatLabel.classList.toggle('hot', w.flameOverheated || w.flameHeat > 0.78);
    }
    if (w.reloading > 0 && !melee) {
      this.el.reloadWrap.classList.add('on');
      this.el.reloadBar.style.width = `${(1 - w.reloading / w.reloadTotal) * 100}%`;
    } else this.el.reloadWrap.classList.remove('on');

    // mira dinâmica
    const gap = 4 + w.currentSpread() * 420;
    const gp = Math.round(gap);
    if (this.cache.gap !== gp) {
      this.cache.gap = gp;
      const [t, b, l, r] = this.el.cross.querySelectorAll('.ch');
      t.style.top = `${-gp - 9}px`; b.style.top = `${gp}px`;
      l.style.left = `${-gp - 9}px`; r.style.left = `${gp}px`;
    }
    this.el.cross.classList.toggle('ads', w.adsT > 0.6);
    const scoped = w.def.id === 'sniper' && w.scopeActive && w.adsT > 0.55;
    this.el.scope.classList.toggle('hidden', !scoped);
    this.el.scope.classList.toggle('active', scoped);
    this.el.scope.style.opacity = scoped ? String(Math.min(1, w.adsT)) : '0';
    this.el.cross.classList.toggle('hidden', scoped);
    if (scoped) {
      this.el.scopeZoom.textContent = `${w.scopeZoom.toFixed(1)}×`;
      this.el.scopeReticle.style.transform = `translate(-50%, -50%) translate(${(w.scopeSwayX * 420).toFixed(1)}px, ${(w.scopeSwayY * 420).toFixed(1)}px)`;
      this.el.scopeBreath.textContent = w.breathHeld
        ? `RESPIRAÇÃO FIRME · ${w.breathLeft.toFixed(1)} s`
        : w.breathLeft <= 0.05 ? 'RECUPERANDO A RESPIRAÇÃO' : 'SEGURE SHIFT PARA FIRMAR';
      this.el.scopeBreath.classList.toggle('steady', w.breathHeld);
    }

    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.el.msg.classList.remove('show'); }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) this.el.sub.classList.remove('show'); }
    if (this.hitT > 0) { this.hitT -= dt; this.el.hit.style.opacity = Math.max(0, this.hitT / 0.18); }
    if (this.vigT > 0) { this.vigT -= dt; this.el.vig.style.opacity = Math.max(0, this.vigT) * this.vigPow; }
    else if (p.health <= 30 && p.alive) this.el.vig.style.opacity = 0.35 + Math.sin(performance.now() / 250) * 0.1;
    else this.el.vig.style.opacity = 0;

    this.drawRadar(dt);
    this.renderCoopRoster(g.network);
  }

  renderCoopRoster(network) {
    const visible = Boolean(network?.active && network.inMatch);
    this.el.coopRoster.classList.toggle('hidden', !visible);
    if (!visible) return;
    const players = Array.from(network.players.values());
    const htmlKey = players.map((entry) => {
      const local = entry.id === network.localId;
      const player = local ? this.game.player : network.remotePlayers.get(entry.id);
      const health = local ? this.game.player.health : (player?.health ?? entry.health ?? 0);
      const alive = local ? this.game.player.alive : (player?.alive ?? entry.alive);
      const score = local && network.isHost ? this.game.score : (entry.score ?? player?.score ?? 0);
      return `${entry.id}|${entry.name}|${Math.ceil(health)}|${alive}|${score}`;
    }).join(';');
    if (this.cache.coopRoster === htmlKey) return;
    this.cache.coopRoster = htmlKey;
    this.el.coopRosterItems.replaceChildren();
    for (const entry of players) {
      const local = entry.id === network.localId;
      const player = local ? this.game.player : network.remotePlayers.get(entry.id);
      const health = local ? this.game.player.health : (player?.health ?? entry.health ?? 0);
      const alive = local ? this.game.player.alive : (player?.alive ?? entry.alive);
      const score = local && network.isHost ? this.game.score : (entry.score ?? player?.score ?? 0);
      const row = document.createElement('div');
      row.className = `coop-player${alive ? '' : ' dead'}`;
      const name = document.createElement('span');
      name.className = 'coop-player-name';
      name.textContent = `${entry.name}${local ? ' (você)' : ''}`;
      const stats = document.createElement('span');
      stats.className = 'coop-player-stats';
      stats.textContent = `${alive ? `${Math.ceil(health)} HP` : 'DERROTADO'} · ${Math.round(score)} pts`;
      row.append(name, stats);
      this.el.coopRosterItems.append(row);
    }
  }

  showMessage(text, dur = 2, cls = '') {
    this.msgText = text;
    this.el.msg.textContent = text;
    this.el.msg.className = 'show' + (cls ? ' ' + cls : '');
    this.msgT = dur;
  }

  hideMessageIf(text) {
    if (this.msgText === text) { this.msgT = 0; this.el.msg.classList.remove('show'); }
  }

  showSub(text, dur = 2) {
    this.el.sub.textContent = text;
    this.el.sub.classList.add('show');
    this.subT = dur;
  }

  clearMessages() {
    this.msgT = this.subT = 0;
    this.el.msg.classList.remove('show');
    this.el.sub.classList.remove('show');
  }

  hitmarker(head) {
    this.hitT = 0.18;
    this.el.hit.classList.toggle('head', !!head);
    this.el.hit.style.opacity = 1;
  }

  damageFlash(pow) {
    this.vigT = 0.45;
    this.vigPow = 0.6 + pow;
  }

  damageFrom(pos) {
    this.dmgDirs.push({ x: pos.x, z: pos.z, t: 1.2 });
    if (this.dmgDirs.length > 6) this.dmgDirs.shift();
  }

  setLockHint(on) { this.el.lockHint.classList.toggle('hidden', !on); }

  drawRadar(dt) {
    const g = this.game, ctx = this.radarCtx, p = g.player;
    const W = 160, R = 76, range = 40, sc = R / range;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.strokeStyle = 'rgba(111,243,214,0.25)';
    ctx.lineWidth = 1;
    for (const rr of [R / 3, (2 * R) / 3, R]) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
    // varredura
    const a = (performance.now() / 1000) * 2;
    ctx.fillStyle = 'rgba(111,243,214,0.08)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a, a + 0.6); ctx.closePath(); ctx.fill();
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    const toRadar = (x, z) => {
      const dx = x - p.pos.x, dz = z - p.pos.z;
      // gira para que "frente" fique para cima
      const rx = dx * cos - dz * sin;
      const rz = dx * sin + dz * cos;
      return [rx * sc, rz * sc];
    };
    for (const e of g.enemies.list) {
      if (!e.alive) continue;
      let [x, y] = toRadar(e.pos.x, e.pos.z);
      const d = Math.hypot(x, y);
      if (d > R - 3) { x *= (R - 3) / d; y *= (R - 3) / d; }
      ctx.fillStyle = e.kind === 'drone' ? '#ff4bd2' : e.kind === 'dog' ? '#65d5ff' : e.kind === 'sentry' ? '#ffb627' : '#ff4b3a';
      ctx.beginPath();
      if (e.kind === 'drone') { ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y + 3); ctx.lineTo(x - 4, y + 3); ctx.closePath(); }
      else if (e.kind === 'sentry') ctx.rect(x - 4, y - 4, 8, 8);
      else if (e.kind === 'dog') { ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); }
      else ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const k of g.enemies.pickups) {
      const [x, y] = toRadar(k.grp.position.x, k.grp.position.z);
      if (Math.hypot(x, y) > R) continue;
      ctx.fillStyle = k.type === 'health' ? '#7dff6a' : '#ffb627';
      ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    }
    // indicadores de dano
    for (let i = this.dmgDirs.length - 1; i >= 0; i--) {
      const d = this.dmgDirs[i];
      d.t -= dt;
      if (d.t <= 0) { this.dmgDirs.splice(i, 1); continue; }
      const [x, y] = toRadar(d.x, d.z);
      const ang = Math.atan2(y, x);
      ctx.strokeStyle = `rgba(255,75,58,${Math.min(1, d.t)})`;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, R - 2, ang - 0.3, ang + 0.3); ctx.stroke();
    }
    // jogador
    ctx.fillStyle = '#6ff3d6';
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  statsHtml(title) {
    const g = this.game;
    const acc = g.weapons.shotsFired ? Math.round((g.weapons.hits / g.weapons.shotsFired) * 100) : 0;
    return `${title ? `<div>${title}</div>` : ''}
      <div>Pontuação: <b>${g.score}</b></div>
      <div>Onda alcançada: <b>${g.waves.wave}</b> de ${TOTAL_WAVES}</div>
      <div>Robôs: <b>${g.kills.robot}</b> · Drones: <b>${g.kills.drone}</b></div>
      <div>Cães-robôs: <b>${g.kills.dog}</b> · Sentinelas: <b>${g.kills.sentry}</b></div>
      <div>Precisão: <b>${acc}%</b> · Tiros na cabeça: <b>${g.kills.head}</b></div>
      <div>${g.score >= g.best && g.score > 0 ? '<b>Novo recorde!</b>' : `Recorde: ${g.best}`}</div>`;
  }
}
