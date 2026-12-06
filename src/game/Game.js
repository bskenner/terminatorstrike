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
import * as TX from './textures.js';

const SCORE = { robot: 100, drone: 150, head: 50 };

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
    this.input = new Input(this, r.domElement);

    this.state = 'menu';
    this.score = 0;
    this.kills = { robot: 0, drone: 0, head: 0 };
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
    $('btn-play').addEventListener('click', () => this.newGame());
    $('btn-restart').addEventListener('click', () => this.newGame());
    $('btn-again').addEventListener('click', () => this.newGame());
    $('btn-restart-pause').addEventListener('click', () => this.newGame());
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
    this.sfx.init();
    this.enemies.clear();
    this.effects.clear();
    this.player.reset();
    this.weapons.reset();
    this.waves.reset();
    this.score = 0;
    this.kills = { robot: 0, drone: 0, head: 0 };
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

  onVictory() {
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
    this.addScore(SCORE[e.kind] + (head ? SCORE.head : 0));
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
    if (this.state === 'playing' && !frozen) {
      this.player.update(dt);
      this.weapons.update(dt);
      this.enemies.update(dt);
      this.waves.update(dt);
      this.effects.update(dt);
      this.ui.update(dt);
    } else if (this.state === 'gameover' || this.state === 'victory') {
      // o mundo continua animando ao fundo
      this.enemies.update(dt);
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
    if (this.state === 'playing' || this.state === 'paused') {
      r.clearDepth();
      r.render(this.viewScene, this.viewCamera);
    }
  }
}
