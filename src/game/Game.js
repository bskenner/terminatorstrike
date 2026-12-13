// Orquestra o jogo: renderização, estados (menu, jogando, pausa, derrota, vitória),
// pontuação e o laço principal.
import * as THREE from 'three';
import { World } from './World.js';
import { Player } from './Player.js';
import { WeaponSystem } from './Weapons.js';
import { EnemyManager } from './Enemies.js';
import { Effects } from './Effects.js';
import { Sfx } from './Audio.js';
import { UI } from './UI.js';
import { Input, wheelThresholdForSensitivity } from './Input.js';
import { WaveManager } from './Waves.js';
import { NetworkManager } from './Network.js';
import * as TX from './textures.js';

const SCORE = { robot: 100, drone: 150, dog: 225, sentry: 400, head: 50 };

export class Game {
  constructor(container) {
    this.container = container;
    this.settings = this.loadSettings();
    this.best = Number(localStorage.getItem('ts.best') || 0) || 0;

    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.VSMShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.autoClear = false;
    container.appendChild(r.domElement);
    this.renderer = r;

    this.scene = new THREE.Scene();
    this.scene.background = TX.skyTexture();
    this.scene.fog = new THREE.Fog(0xb2a087, 42, 185);
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 500);
    this.scene.add(this.camera);

    // luzes
    const hemi = new THREE.HemisphereLight(0xf4dfbc, 0x57422d, 1.2);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffd7a8, 2.2);
    sun.position.set(35, 55, 20);
    sun.castShadow = true;
    sun.shadow.radius = 3;
    sun.shadow.blurSamples = 4;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58; sc.near = 1; sc.far = 160;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.scene.add(new THREE.AmbientLight(0xffe7c7, 0.22));

    // cena separada para a arma em primeira pessoa (não atravessa paredes)
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 10);
    this.viewScene.add(this.viewCamera);
    this.viewScene.add(new THREE.HemisphereLight(0xf4dfbc, 0x57422d, 1.6));
    const vsun = new THREE.DirectionalLight(0xffd7a8, 1.8);
    vsun.position.set(1, 2, 1);
    this.viewScene.add(vsun);

    this.sfx = new Sfx();
    this.sfx.setVolume(this.settings.volume);
    this.world = new World(this.scene);
    this.effects = new Effects(this.scene);
    this.player = new Player(this);
    this.ui = new UI(this);
    this.weapons = new WeaponSystem(this);
    this.enemies = new EnemyManager(this);
    this.waves = new WaveManager(this);
    this.network = new NetworkManager(this);
    this.input = new Input(this, r.domElement);

    this.state = 'menu';
    this.score = 0;
    this.kills = { robot: 0, drone: 0, dog: 0, sentry: 0, head: 0 };
    this.time = 0;
    this.lastT = performance.now();
    this.menuT = 0;

    this.bindUI();
    window.addEventListener('resize', () => this.onResize());
    this.ui.show('menu');
    this.ui.weaponChanged();
    r.setAnimationLoop(() => this.loop());
  }

  loadSettings() {
    const d = { sensitivity: 1, volume: 0.7, wheelSensitivity: 1 };
    try {
      const s = JSON.parse(localStorage.getItem('ts.settings') || '{}');
      const value = Number(s.wheelSensitivity);
      return {
        ...d,
        ...s,
        wheelSensitivity: Number.isFinite(value) ? Math.round(Math.max(1, Math.min(5, value))) : d.wheelSensitivity,
      };
    } catch { return d; }
  }

  saveSettings() {
    try { localStorage.setItem('ts.settings', JSON.stringify(this.settings)); } catch { /* ignore */ }
  }

  bindUI() {
    const $ = (id) => document.getElementById(id);
    const sens = $('sens'), pauseSens = $('pause-sens'), wheelSens = $('wheel-sens'), vol = $('vol');
    const mouseOutputs = [$('sens-val'), $('pause-sens-val')];
    const wheelLabels = ['Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta'];
    const setMouseSensitivity = (value) => {
      this.settings.sensitivity = Number(value);
      sens.value = pauseSens.value = String(this.settings.sensitivity);
      mouseOutputs.forEach((output) => { output.textContent = this.settings.sensitivity.toFixed(1); });
      this.saveSettings();
    };
    const setWheelSensitivity = (value) => {
      this.settings.wheelSensitivity = Math.round(Math.max(1, Math.min(5, Number(value))));
      wheelSens.value = String(this.settings.wheelSensitivity);
      const threshold = wheelThresholdForSensitivity(this.settings.wheelSensitivity);
      $('wheel-sens-val').textContent = `${wheelLabels[this.settings.wheelSensitivity - 1]} · ${threshold} px`;
      this.saveSettings();
    };
    const setVolume = (value) => {
      this.settings.volume = Number(value);
      vol.value = String(this.settings.volume);
      $('vol-val').textContent = `${Math.round(this.settings.volume * 100)}%`;
      this.sfx.setVolume(this.settings.volume);
      this.saveSettings();
    };
    sens.addEventListener('input', () => setMouseSensitivity(sens.value));
    pauseSens.addEventListener('input', () => setMouseSensitivity(pauseSens.value));
    wheelSens.addEventListener('input', () => setWheelSensitivity(wheelSens.value));
    vol.addEventListener('input', () => setVolume(vol.value));
    setMouseSensitivity(this.settings.sensitivity);
    setWheelSensitivity(this.settings.wheelSensitivity);
    setVolume(this.settings.volume);
    const nickname = $('mp-nickname');
    nickname.value = localStorage.getItem('ts.nickname') || '';
    nickname.addEventListener('input', () => {
      try { localStorage.setItem('ts.nickname', nickname.value.slice(0, 18)); } catch {}
    });
    const inviteCode = new URLSearchParams(location.search).get('sala');
    if (inviteCode) $('mp-room-code').value = inviteCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const lockMenuButtons = (locked) => {
      for (const id of ['btn-single', 'btn-create-room', 'btn-join-room']) $(id).disabled = locked;
    };
    $('btn-single').addEventListener('click', () => {
      if (this.network.active) this.network.leaveRoom();
      this.newGame();
    });
    $('btn-create-room').addEventListener('click', async () => {
      $('mp-error').textContent = '';
      if (!nickname.value.trim()) {
        this.setNetworkError('Digite um apelido para criar a sala.');
        nickname.focus();
        return;
      }
      lockMenuButtons(true);
      try {
        await this.network.createRoom(nickname.value);
        try { localStorage.setItem('ts.nickname', this.network.localName); } catch {}
      } catch (error) {
        this.setNetworkError(error.message || 'Não foi possível criar a sala.', false);
      } finally { lockMenuButtons(false); }
    });
    $('btn-join-room').addEventListener('click', async () => {
      $('mp-error').textContent = '';
      if (!nickname.value.trim()) {
        this.setNetworkError('Digite um apelido para entrar na sala.');
        nickname.focus();
        return;
      }
      lockMenuButtons(true);
      try {
        await this.network.joinRoom($('mp-room-code').value, nickname.value);
        try { localStorage.setItem('ts.nickname', this.network.localName); } catch {}
      } catch (error) {
        this.setNetworkError(error.message || 'Sala não encontrada', false);
      } finally { lockMenuButtons(false); }
    });
    $('btn-lobby-ready').addEventListener('click', () => this.network.toggleReady());
    $('btn-lobby-start').addEventListener('click', () => this.network.startMatch());
    $('btn-lobby-back').addEventListener('click', () => this.toMenu());
    $('btn-copy-room').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.network.roomCode);
        this.setLobbyError('Código copiado.');
      } catch { this.setLobbyError('Não foi possível copiar automaticamente.'); }
    });
    $('btn-copy-invite').addEventListener('click', async () => {
      const invite = await this.network.copyInvite();
      this.setLobbyError(`Link de convite: ${invite}`);
    });
    $('btn-restart').addEventListener('click', () => this.restartMatch());
    $('btn-again').addEventListener('click', () => this.restartMatch());
    $('btn-restart-pause').addEventListener('click', () => this.restartMatch());
    $('btn-resume').addEventListener('click', () => this.resume());
    $('btn-pause-settings').addEventListener('click', () => this.showPauseSettings(true));
    $('btn-pause-settings-back').addEventListener('click', () => this.showPauseSettings(false));
    for (const id of ['btn-menu', 'btn-menu2', 'btn-menu3']) $(id).addEventListener('click', () => this.toMenu());
  }

  showPauseSettings(show) {
    document.getElementById('pause-main').classList.toggle('hidden', show);
    document.getElementById('pause-settings').classList.toggle('hidden', !show);
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = w / h;
    this.viewCamera.updateProjectionMatrix();
  }

  // ---------- estados ----------
  newGame() {
    if (this.network.active) this.network.leaveRoom();
    this.sfx.init();
    this.enemies.clear();
    this.effects.clear();
    this.player.reset();
    this.weapons.reset();
    this.waves.reset();
    this.score = 0;
    this.kills = { robot: 0, drone: 0, dog: 0, sentry: 0, head: 0 };
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
    this.ui.clearMessages();
    this.ui.show(null);
    this.state = 'playing';
    this.enterGameMode();
    this.input.requestLock();
    this.ui.setLockHint(!this.input.locked);
    this.waves.start(1);
    this.lastT = performance.now();
  }

  restartMatch() {
    if (this.network.active) {
      if (!this.network.isHost) {
        this.ui.showMessage('Apenas o admin pode reiniciar a partida.', 2, 'danger');
        return;
      }
      this.network.roomState = 'lobby';
      for (const player of this.network.players.values()) player.ready = true;
      this.network.startMatch();
      return;
    }
    this.newGame();
  }

  newNetworkMatch(spawn, isHost) {
    this.sfx.init();
    this.enemies.clear();
    this.network.enemyReplicas.clear();
    this.effects.clear();
    this.player.reset();
    this.player.pos.copy(new THREE.Vector3(...spawn));
    this.player.updateCamera();
    this.weapons.reset();
    this.waves.reset();
    this.score = 0;
    this.kills = { robot: 0, drone: 0, dog: 0, sentry: 0, head: 0 };
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
    this.ui.clearMessages();
    this.ui.show(null);
    this.state = 'playing';
    const spawnMap = isHost ? this.network.spawnMap() : null;
    if (isHost) {
      for (const entry of this.network.players.values()) entry.score = 0;
      this.network.applyRespawn(spawnMap);
      this.waves.start(1);
    } else {
      this.waves.wave = 1;
      this.waves.total = 0;
      this.waves.active = false;
      this.waves.queue = [];
    }
    this.enterGameMode();
    this.input.requestLock();
    this.ui.setLockHint(!this.input.locked);
    this.lastT = performance.now();
  }

  startCoopClient(message) {
    const spawn = message.spawns?.[this.network.localId] || [this.world.playerSpawn.x, this.world.playerSpawn.y, this.world.playerSpawn.z];
    this.newNetworkMatch(spawn, false);
  }

  openLobby() {
    this.state = 'lobby';
    document.getElementById('mp-error').textContent = '';
    this.ui.show('lobby');
    this.updateLobbyUI();
  }

  updateLobbyUI() {
    if (!this.network?.active) return;
    const $ = (id) => document.getElementById(id);
    const host = this.network.isHost;
    $('lobby-heading').textContent = host ? 'SALA CRIADA' : 'ENTRANDO NA SALA';
    $('lobby-code').textContent = this.network.roomCode || '------';
    const invite = `${location.origin}${location.pathname}?sala=${this.network.roomCode}`;
    $('lobby-invite').href = invite;
    $('lobby-invite').textContent = invite;
    $('lobby-status').textContent = host
      ? 'Compartilhe o código. A partida começa quando todos estiverem prontos.'
      : 'Marque Pronto quando estiver preparado para jogar.';
    $('btn-lobby-ready').classList.toggle('hidden', host);
    $('btn-lobby-start').classList.toggle('hidden', !host);
    const local = this.network.players.get(this.network.localId);
    $('btn-lobby-ready').textContent = local?.ready ? 'Pronto ✓' : 'Pronto';
    const start = $('btn-lobby-start');
    const everyoneReady = Array.from(this.network.players.values()).every((p) => p.id === this.network.localId || p.ready);
    start.disabled = !everyoneReady || this.network.players.size < 2;
    start.title = start.disabled ? 'Aguarde pelo menos um jogador e a confirmação de todos.' : '';
    const list = $('lobby-players');
    list.replaceChildren();
    for (const player of this.network.players.values()) {
      const row = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `${player.name}${player.id === this.network.localId ? ' (admin)' : ''}`;
      const status = document.createElement('span');
      status.className = player.ready ? 'player-ready' : 'player-waiting';
      status.textContent = player.ready ? 'PRONTO' : 'AGUARDANDO';
      row.append(name, status);
      if (host && player.id !== this.network.localId) {
        const kick = document.createElement('button');
        kick.className = 'btn btn-kick';
        kick.type = 'button';
        kick.textContent = 'Remover';
        kick.addEventListener('click', () => this.network.kickPlayer(player.id));
        row.append(kick);
      }
      list.append(row);
    }
  }

  setNetworkError(message, inLobby = false) {
    const target = document.getElementById(inLobby ? 'lobby-error' : 'mp-error');
    if (target) target.textContent = String(message || '');
  }

  setLobbyError(message) { this.setNetworkError(message, true); }

  onAdminLeftRoom() {
    this.network.disconnect(true);
    this.toMenu();
    this.setNetworkError('O admin encerrou a sala', false);
  }

  onAllPlayersDead(broadcast = false) {
    if (this.state === 'gameover') return;
    if (broadcast && this.network.isHost) this.network.broadcast({ type: 'gameover' });
    this.state = 'gameover';
    this.weapons.cancelMelee();
    this.weapons.setTrigger(false);
    this.saveBest();
    this.ui.showMessage('Toda a equipe foi derrotada', 2, 'danger');
    this.sfx.defeat();
    this.input.exitLock();
    this.exitGameMode();
    setTimeout(() => {
      if (this.state !== 'gameover') return;
      this.ui.el.goStats.innerHTML = this.ui.statsHtml();
      this.ui.show('gameover');
    }, 1000);
  }

  getPlayers() {
    return [this.player, ...(this.network?.active ? this.network.remotePlayers.values() : [])];
  }

  getNearestLivingPlayer(position) {
    let closest = null, best = Infinity;
    for (const player of this.getPlayers()) {
      if (!player.alive) continue;
      const dx = player.pos.x - position.x, dz = player.pos.z - position.z;
      const distance = dx * dx + dz * dz;
      if (distance < best) { best = distance; closest = player; }
    }
    return closest;
  }

  updateSpectatorCamera(dt) {
    const target = this.network?.getLivingPlayers().find((player) => player !== this.player);
    if (!target) return;
    const position = target.eyePos.clone();
    position.y += 0.05;
    this.camera.position.lerp(position, 1 - Math.exp(-dt * 8));
    this.camera.rotation.set(target.pitch || 0, target.yaw || 0, 0);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.weapons.cancelMelee();
    this.weapons.setTrigger(false);
    this.showPauseSettings(false);
    this.ui.el.pauseMsg.textContent = 'O jogo está parado. Clique em Continuar para voltar à trincheira.';
    this.ui.show('pause');
    this.input.exitLock();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.sfx.init();
    this.state = 'playing';
    this.ui.show(null);
    this.enterGameMode();
    this.input.requestLock();
    this.ui.setLockHint(!this.input.locked);
    this.lastT = performance.now();
  }

  toMenu() {
    if (this.network.active) this.network.leaveRoom();
    this.state = 'menu';
    this.weapons.cancelMelee();
    this.enemies.clear();
    this.effects.clear();
    this.input.exitLock();
    this.exitGameMode();
    this.ui.updateBest();
    this.ui.show('menu');
  }

  onLockError() {
    if (this.state === 'playing') {
      this.ui.setLockHint(true);
    }
  }

  onPlayerDeath() {
    if (this.network.active) {
      this.weapons.cancelMelee();
      this.weapons.setTrigger(false);
      this.ui.showMessage('Você caiu — será reanimado na próxima onda', 3, 'danger');
      if (this.network.isHost) this.network.checkPartyWipe();
      return;
    }
    this.state = 'gameover';
    this.weapons.cancelMelee();
    this.weapons.setTrigger(false);
    this.saveBest();
    this.ui.showMessage('Você foi derrotado', 3, 'danger');
    this.sfx.defeat();
    this.input.exitLock();
    this.exitGameMode();
    // pequena pausa dramática antes da tela de derrota
    setTimeout(() => {
      if (this.state !== 'gameover') return;
      this.ui.el.goStats.innerHTML = this.ui.statsHtml();
      this.ui.show('gameover');
    }, 1400);
  }

  pauseFromNetwork(paused) {
    if (paused && this.state === 'playing') {
      this.state = 'paused';
      this.ui.show('pause');
    } else if (!paused && this.state === 'paused') {
      this.state = 'playing';
      this.ui.show(null);
      this.input.requestLock();
    }
  }

  onVictory() {
    if (this.network.isHost) this.network.broadcast({ type: 'victory' });
    this.state = 'victory';
    this.weapons.cancelMelee();
    this.weapons.setTrigger(false);
    this.saveBest();
    this.sfx.victory();
    this.input.exitLock();
    this.exitGameMode();
    this.ui.el.vicStats.innerHTML = this.ui.statsHtml('Todas as ondas foram repelidas.');
    this.ui.show('victory');
  }

  saveBest() {
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem('ts.best', String(this.best)); } catch { /* ignore */ }
    }
  }

  enterGameMode() {
    try {
      const fullscreen = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      if (fullscreen && typeof fullscreen.catch === 'function') fullscreen.catch(() => {});
    } catch { /* alguns painéis de prévia não permitem tela cheia */ }
    try {
      const keyboardLock = navigator.keyboard?.lock?.();
      if (keyboardLock && typeof keyboardLock.catch === 'function') keyboardLock.catch(() => {});
    } catch { /* atalhos continuam protegidos por preventDefault quando possível */ }
  }

  exitGameMode() {
    try { navigator.keyboard?.unlock?.(); } catch { /* API opcional */ }
    if (document.fullscreenElement && document.exitFullscreen) {
      const exit = document.exitFullscreen();
      if (exit && typeof exit.catch === 'function') exit.catch(() => {});
    }
  }

  addScore(n) { this.score += Math.round(n); }

  onEnemyKilled(e, head) {
    this.kills[e.kind]++;
    if (head) this.kills.head++;
    const points = SCORE[e.kind] + (head ? SCORE.head : 0);
    if (this.network.active) this.network.awardKill(this.network.damageOwnerId || this.network.localId, points);
    else this.addScore(points);
    this.enemies.dropPickup(e.pos);
  }

  // Tiro do jogador: devolve o primeiro objeto atingido (inimigo ou cenário).
  raycastShot(origin, dir, maxDist) {
    let hit = null, best = maxDist;
    const w = this.world.raycast(origin, dir, maxDist);
    if (w) { best = w.dist; hit = { type: 'world', dist: w.dist, normal: w.normal }; }
    const e = this.enemies.raycast(origin, dir, best);
    if (e) hit = { type: 'enemy', dist: e.dist, enemy: e.enemy, head: e.head };
    if (hit) hit.point = origin.clone().addScaledVector(dir, hit.dist);
    return hit;
  }

  raycastShotMulti(origin, dir, maxDist, maxEnemies = 2) {
    const wall = this.world.raycast(origin, dir, maxDist);
    const limit = wall ? wall.dist : maxDist;
    const hits = [];
    for (const enemy of this.enemies.list) {
      if (!enemy.alive) continue;
      const hit = enemy.hitTest(origin, dir, limit);
      if (hit && hit.dist <= limit) {
        hits.push({
          type: 'enemy', dist: hit.dist, enemy, head: hit.head,
          point: origin.clone().addScaledVector(dir, hit.dist),
        });
      }
    }
    hits.sort((a, b) => a.dist - b.dist);
    if (hits.length) return hits.slice(0, maxEnemies);
    if (wall) return [{ type: 'world', dist: wall.dist, normal: wall.normal, point: origin.clone().addScaledVector(dir, wall.dist) }];
    return [];
  }

  // ---------- laço principal ----------
  loop() {
    const now = performance.now();
    let dt = (now - this.lastT) / 1000;
    this.lastT = now;
    if (!(dt >= 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    this.time += dt;
    this.world.update(this.time);

    // se o mouse foi solto sem pausar (ex.: navegador recusou a captura), congela a ação
    const frozen = this.state === 'playing' && this.input.everLocked && !this.input.locked;
    if (this.state === 'playing') {
      if (!frozen) {
        if (this.player.alive) this.player.update(dt);
        else this.updateSpectatorCamera(dt);
        if (this.player.alive) this.weapons.update(dt);
      }
      if ((!this.network.active && !frozen) || this.network.isHost) {
        this.enemies.update(dt);
        this.waves.update(dt);
      }
      if (this.network.active) this.network.update(dt);
      if (!frozen || this.network.active) {
        this.effects.update(dt);
        this.ui.update(dt);
      }
    } else if (this.state === 'paused') {
      if (this.network.active) this.network.update(dt);
      this.effects.update(dt);
      this.ui.update(dt);
    } else if (this.state === 'gameover' || this.state === 'victory') {
      // o mundo continua animando ao fundo
      if (!this.network.active || this.network.isHost) this.enemies.update(dt);
      this.effects.update(dt);
      this.ui.update(dt);
      if (this.state === 'gameover') {
        // câmera "cai" ao ser derrotado
        this.player.pitch += (0.5 - this.player.pitch) * Math.min(1, dt * 2);
        this.player.pos.y = Math.max(-1.0, this.player.pos.y - dt * 0.8);
        this.player.updateCamera();
      }
    } else if (this.state === 'menu') {
      // câmera panorâmica na tela inicial
      this.menuT += dt * 0.06;
      const r = 30;
      this.camera.position.set(Math.cos(this.menuT) * r, 9 + Math.sin(this.menuT * 2) * 1.5, Math.sin(this.menuT) * r);
      this.camera.lookAt(0, 0, 0);
      this.effects.update(dt);
    }

    const L = this.sfx.listener;
    L.x = this.camera.position.x; L.z = this.camera.position.z; L.yaw = this.player.yaw;

    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    if ((this.state === 'playing' || this.state === 'paused') && this.player.alive) {
      r.clearDepth();
      r.render(this.viewScene, this.viewCamera);
    }
  }
}
