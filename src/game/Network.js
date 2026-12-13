import * as THREE from 'three';
import { Peer } from 'peerjs';
import { WEAPONS } from './Weapons.js';
import { NetworkAvatar } from './NetworkAvatar.js';

const PEER_OPTIONS = {
  host: '0.peerjs.com',
  port: 443,
  path: '/',
  secure: true,
  debug: 1,
  config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
};
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICK = 1 / 20;
const cleanName = (name) => String(name || '').trim().replace(/\s+/g, ' ').slice(0, 18) || 'Soldado';
const vec3 = (value) => new THREE.Vector3(Number(value?.[0]) || 0, Number(value?.[1]) || 0, Number(value?.[2]) || 0);

export class NetworkPlayer {
  constructor(game, id, name, position = new THREE.Vector3()) {
    this.game = game;
    this.id = id;
    this.name = cleanName(name);
    this.pos = position.clone();
    this.vel = new THREE.Vector3();
    this.eyePos = position.clone().add(new THREE.Vector3(0, 1.62, 0));
    this.height = 1.75;
    this.eye = 1.62;
    this.radius = 0.35;
    this.yaw = 0;
    this.pitch = 0;
    this.crouched = false;
    this.health = 100;
    this.maxHealth = 100;
    this.alive = true;
    this.score = 0;
    this.lastStateAt = 0;
    this.avatar = new NetworkAvatar(game, id, this.name);
  }

  applyMovement(data) {
    const x = Number(data.x), y = Number(data.y), z = Number(data.z);
    if (![x, y, z].every(Number.isFinite)) return;
    this.pos.set(x, y, z);
    this.eye = data.crouched ? 1.02 : 1.62;
    this.height = data.crouched ? 1.15 : 1.75;
    this.eyePos.set(x, y + this.eye, z);
    this.yaw = Number(data.yaw) || 0;
    this.pitch = Number(data.pitch) || 0;
    this.crouched = Boolean(data.crouched);
    const vx = Number(data.vx) || 0, vz = Number(data.vz) || 0;
    this.vel.set(vx, 0, vz);
    this.lastStateAt = Date.now();
  }

  applySnapshot(data) {
    if (data.name && data.name !== this.name) {
      this.name = cleanName(data.name);
      this.avatar.setName(this.name);
    }
    this.applyMovement(data);
    this.health = Math.max(0, Number(data.health) || 0);
    this.score = Number(data.score) || 0;
    this.alive = Boolean(data.alive);
  }

  respawn(position) {
    this.pos.copy(position);
    this.eye = 1.62;
    this.height = 1.75;
    this.eyePos.set(position.x, position.y + this.eye, position.z);
    this.vel.set(0, 0, 0);
    this.health = this.maxHealth;
    this.alive = true;
    this.crouched = false;
  }

  damage(amount) {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    if (this.health === 0) {
      this.alive = false;
      this.game.network?.checkPartyWipe();
    }
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  toState(playerInfo = {}) {
    return {
      id: this.id, name: this.name, x: this.pos.x, y: this.pos.y, z: this.pos.z,
      yaw: this.yaw, pitch: this.pitch, vx: this.vel.x, vz: this.vel.z,
      crouched: this.crouched, health: this.health, alive: this.alive,
      score: Number(playerInfo.score ?? this.score) || 0,
    };
  }
}

export class NetworkManager {
  constructor(game) {
    this.game = game;
    this.peer = null;
    this.role = null;
    this.roomState = 'idle';
    this.roomCode = '';
    this.localId = '';
    this.localName = '';
    this.clientConn = null;
    this.connections = new Map();
    this.players = new Map();
    this.remotePlayers = new Map();
    this.avatars = new Map();
    this.sendTimer = 0;
    this.snapshotTimer = 0;
    this.entitySequence = 0;
    this.enemyReplicas = new Map();
    this.remoteFlames = new Map();
    this.flameVisuals = new Map();
    this.suppressClose = false;
    this._joinResolve = null;
    this._joinReject = null;
    this._joinTimer = 0;
    this.closeTimer = 0;
    this.damageOwnerId = null;
  }

  get isHost() { return this.role === 'host'; }
  get isClient() { return this.role === 'client'; }
  get active() { return Boolean(this.role && this.roomState !== 'idle' && this.roomState !== 'closing'); }
  get inMatch() { return this.roomState === 'playing'; }

  nextEntityId() { this.entitySequence += 1; return this.entitySequence; }

  async waitForOpen(peer, timeout = 18000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Não foi possível conectar ao serviço de salas.')), timeout);
      peer.once('open', (id) => { clearTimeout(timer); resolve(id); });
      peer.once('error', (error) => { clearTimeout(timer); reject(error); });
    });
  }

  async createRoom(name) {
    this.resetLocalState();
    this.localName = cleanName(name);
    let lastError;
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = this.makeRoomCode();
      const peer = new Peer(`ts-${code}`, PEER_OPTIONS);
      this.peer = peer;
      try {
        this.localId = await this.waitForOpen(peer);
        this.roomCode = code;
        this.role = 'host';
        this.roomState = 'lobby';
        this.players.set(this.localId, { id: this.localId, name: this.localName, ready: true, score: 0, health: 100, alive: true });
        this.attachPeerHandlers(peer);
        this.game.openLobby();
        this.refreshLobby();
        return code;
      } catch (error) {
        lastError = error;
        peer.destroy();
        if (error?.type !== 'unavailable-id') break;
      }
    }
    this.peer = null;
    throw new Error(lastError?.type === 'network' ? 'Conexão perdida' : 'Não foi possível criar a sala. Tente novamente.');
  }

  async joinRoom(code, name) {
    const normalized = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (normalized.length !== 6) throw new Error('Digite o código de 6 caracteres.');
    this.resetLocalState();
    this.localName = cleanName(name);
    this.roomCode = normalized;
    this.peer = new Peer(undefined, PEER_OPTIONS);
    const peer = this.peer;
    try {
      this.localId = await this.waitForOpen(peer);
    } catch {
      peer.destroy();
      this.peer = null;
      throw new Error('Conexão perdida');
    }
    this.role = 'client';
    this.clientConn = peer.connect(`ts-${normalized}`, { reliable: true, serialization: 'json' });
    return new Promise((resolve, reject) => {
      this._joinResolve = resolve;
      this._joinReject = reject;
      this._joinTimer = setTimeout(() => this.failJoin('Sala não encontrada'), 12000);
      this.bindConnection(this.clientConn, this.localId);
      this.clientConn.on('open', () => this.sendTo(this.clientConn, { type: 'hello', name: this.localName }));
      peer.on('error', (error) => {
        if (error?.type === 'peer-unavailable') this.failJoin('Sala não encontrada');
      });
    });
  }

  makeRoomCode() {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => ROOM_ALPHABET[byte % ROOM_ALPHABET.length]).join('');
  }

  attachPeerHandlers(peer) {
    if (this.isHost) peer.on('connection', (conn) => this.handleIncoming(conn));
    peer.on('disconnected', () => {
      if (!this.isClient || this.roomState === 'idle' || this.clientConn?.open) return;
      try { peer.reconnect(); } catch { this.handleConnectionLost(); }
    });
    peer.on('error', (error) => {
      if (this.isClient && error?.type === 'peer-unavailable') this.failJoin('Sala não encontrada');
    });
  }

  handleIncoming(conn) {
    this.bindConnection(conn, conn.peer);
  }

  bindConnection(conn, peerId) {
    if (!conn) return;
    conn.on('data', (message) => this.handleMessage(peerId, conn, message));
    conn.on('close', () => this.handlePeerClosed(peerId, conn));
    conn.on('error', () => {
      if (this.isClient && this.roomState !== 'idle') this.handleConnectionLost();
    });
  }

  handleMessage(peerId, conn, message) {
    if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;
    if (this.isHost) {
      if (message.type === 'hello') return this.acceptPlayer(peerId, conn, message.name);
      if (!this.players.has(peerId)) return;
      if (message.type === 'ready') {
        const entry = this.players.get(peerId);
        entry.ready = Boolean(message.ready);
        this.broadcastLobby();
      } else if (message.type === 'input' && this.roomState === 'playing') {
        const state = message.state || {};
        this.remotePlayers.get(peerId)?.applyMovement(state);
        const direction = vec3(state.flameDirection);
        this.remoteFlames.set(peerId, {
          active: Boolean(state.flame) && state.weapon === 'flamer' && direction.lengthSq() > 0.5,
          direction: direction.normalize(),
        });
      } else if (message.type === 'shot' && this.roomState === 'playing') {
        this.handleRemoteShot(peerId, message);
      } else if (message.type === 'melee' && this.roomState === 'playing') {
        this.handleRemoteMelee(peerId, message);
      }
      return;
    }
    if (!this.isClient) return;
    if (message.type === 'joined') {
      clearTimeout(this._joinTimer);
      this.localId = message.id;
      this.roomState = 'lobby';
      this.players = new Map((message.players || []).map((entry) => [entry.id, entry]));
      this.attachPeerHandlers(this.peer);
      this.game.openLobby();
      this.refreshLobby();
      this._joinResolve?.(this.roomCode);
      this._joinResolve = null;
      this._joinReject = null;
    } else if (message.type === 'error') {
      const text = message.message || 'Sala não encontrada';
      if (this._joinReject) this.failJoin(text);
      else this.game.setNetworkError(text, true);
    } else if (message.type === 'lobby') {
      this.players = new Map((message.players || []).map((entry) => [entry.id, entry]));
      this.refreshLobby();
    } else if (message.type === 'kicked') {
      this.game.setNetworkError('Você foi removido da sala.', true);
      this.disconnect(false);
      this.game.toMenu(true);
    } else if (message.type === 'start') {
      this.roomState = 'playing';
      this.game.startCoopClient(message);
    } else if (message.type === 'snapshot' && this.roomState === 'playing') {
      this.applySnapshot(message);
    } else if (message.type === 'shot') {
      this.showRemoteShot(message);
    } else if (message.type === 'enemy-event') {
      this.applyEnemyEvent(message);
    } else if (message.type === 'respawn') {
      this.applyRespawn(message.spawns || {});
    } else if (message.type === 'gameover') {
      this.game.onAllPlayersDead(false);
    } else if (message.type === 'victory') {
      this.game.onVictory();
    } else if (message.type === 'room-closed') {
      this.game.onAdminLeftRoom();
    } else if (message.type === 'player-removed') {
      this.removePlayer(message.id);
      this.refreshRoster();
    } else if (message.type === 'pause') {
      this.game.pauseFromNetwork(true);
    } else if (message.type === 'resume') {
      this.game.pauseFromNetwork(false);
    } else if (message.type === 'pickup') {
      if (message.pickup === 'ammo') this.game.weapons.addAmmoAll(1);
      if (message.pickup === 'health') this.game.player.heal(30);
    }
  }

  acceptPlayer(peerId, conn, name) {
    if (this.roomState !== 'lobby') {
      this.sendTo(conn, { type: 'error', message: this.roomState === 'playing' ? 'Partida já iniciada' : 'Conexão perdida' });
      setTimeout(() => conn.close(), 150);
      return;
    }
    if (this.players.size >= 4) {
      this.sendTo(conn, { type: 'error', message: 'Sala cheia' });
      setTimeout(() => conn.close(), 150);
      return;
    }
    if (this.players.has(peerId)) return;
    const nickname = cleanName(name);
    this.connections.set(peerId, conn);
    this.players.set(peerId, { id: peerId, name: nickname, ready: false, score: 0, health: 100, alive: true });
    this.remotePlayers.set(peerId, new NetworkPlayer(this.game, peerId, nickname));
    this.sendTo(conn, { type: 'joined', id: peerId, players: this.playerList() });
    this.broadcastLobby();
  }

  playerList() {
    return Array.from(this.players.values()).map((p) => ({ ...p }));
  }

  refreshLobby() {
    this.game.updateLobbyUI();
    this.refreshRoster();
  }

  broadcastLobby() {
    const data = { type: 'lobby', players: this.playerList() };
    for (const conn of this.connections.values()) this.sendTo(conn, data);
    this.refreshLobby();
  }

  toggleReady() {
    if (this.isHost) return;
    const current = this.players.get(this.localId)?.ready || false;
    this.sendTo(this.clientConn, { type: 'ready', ready: !current });
  }

  kickPlayer(id) {
    if (!this.isHost || id === this.localId) return;
    const conn = this.connections.get(id);
    if (conn) {
      this.sendTo(conn, { type: 'kicked' });
      setTimeout(() => conn.close(), 100);
    }
    this.removePlayer(id);
    this.broadcastLobby();
    this.sendToAll({ type: 'player-removed', id });
  }

  removePlayer(id) {
    this.connections.delete(id);
    this.players.delete(id);
    const remote = this.remotePlayers.get(id);
    remote?.avatar.remove();
    this.remotePlayers.delete(id);
    const avatar = this.avatars.get(id);
    avatar?.remove();
    this.avatars.delete(id);
    this.remoteFlames.delete(id);
    this.flameVisuals.delete(id);
    this.game.sfx.setFlame(false, `remote-${id}`);
    this.game.updateLobbyUI();
  }

  handlePeerClosed(peerId, conn) {
    if (this.suppressClose) return;
    if (this.isHost && this.connections.get(peerId) === conn) {
      this.removePlayer(peerId);
      this.broadcastLobby();
      this.sendToAll({ type: 'player-removed', id: peerId });
      this.checkPartyWipe();
    } else if (this.isClient && this.clientConn === conn && this.roomState !== 'idle') {
      this.game.onAdminLeftRoom();
    }
  }

  async copyInvite() {
    const link = `${location.origin}${location.pathname}?sala=${this.roomCode}`;
    try {
      await navigator.clipboard.writeText(link);
      return link;
    } catch {
      return link;
    }
  }

  startMatch() {
    if (!this.isHost || this.roomState !== 'lobby') return;
    const notReady = Array.from(this.players.values()).some((p) => p.id !== this.localId && !p.ready);
    if (notReady) {
      this.game.setLobbyError('Aguarde todos ficarem prontos.');
      return;
    }
    this.roomState = 'playing';
    const spawns = this.spawnMap();
    this.game.newNetworkMatch(spawns[this.localId], true);
    this.broadcast({ type: 'start', spawns, wave: 1 });
  }

  spawnMap() {
    const base = this.game.world.playerSpawn;
    const offsets = [[0, 0], [-1.2, 0], [1.2, 0], [0, -1.4]];
    const spawns = {};
    Array.from(this.players.keys()).forEach((id, index) => {
      const offset = offsets[index] || [0, 0];
      spawns[id] = [base.x + offset[0], base.y, base.z + offset[1]];
    });
    return spawns;
  }

  respawnForWave() {
    if (!this.isHost || this.roomState !== 'playing') return;
    const spawns = this.spawnMap();
    this.applyRespawn(spawns);
    this.broadcast({ type: 'respawn', spawns });
  }

  applyRespawn(spawns) {
    for (const [id, position] of Object.entries(spawns)) {
      const point = vec3(position);
      if (id === this.localId) this.game.player.respawn(point);
      else this.remotePlayers.get(id)?.respawn(point);
      const entry = this.players.get(id);
      if (entry) { entry.health = 100; entry.alive = true; }
    }
  }

  update(dt) {
    if (this.roomState === 'playing') {
      if (this.isHost) this.simulateRemoteFlames(dt);
      if (this.isClient) this.renderRemoteFlames(dt);
      this.sendTimer += dt;
      if (this.sendTimer >= TICK) {
        this.sendTimer %= TICK;
        if (this.isClient) this.sendTo(this.clientConn, { type: 'input', state: this.localState() });
        if (this.isHost) {
          this.snapshotTimer += TICK;
          if (this.snapshotTimer >= TICK) {
            this.snapshotTimer = 0;
            this.broadcast(this.makeSnapshot());
          }
        }
      }
    }
    if (this.active) this.interpolateReplicas(dt);
  }

  localState() {
    const p = this.game.player;
    const flameDirection = new THREE.Vector3();
    this.game.camera.getWorldDirection(flameDirection);
    return {
      x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch,
      crouched: p.crouched, vx: p.vel.x, vz: p.vel.z,
      flame: this.game.weapons.flameActive,
      weapon: this.game.weapons.def.id,
      flameDirection: flameDirection.toArray(),
    };
  }

  makeSnapshot() {
    const p = this.game.player;
    const flames = [];
    if (this.game.weapons.flameActive) {
      const direction = new THREE.Vector3();
      this.game.camera.getWorldDirection(direction);
      flames.push({
        id: this.localId, active: true,
        origin: this.game.camera.position.clone().addScaledVector(direction, 0.35).toArray(),
        direction: direction.toArray(),
      });
    }
    for (const [id, state] of this.remoteFlames) {
      const remote = this.remotePlayers.get(id);
      if (!state.active || !remote?.alive) continue;
      flames.push({ id, active: true, origin: remote.eyePos.toArray(), direction: state.direction.toArray() });
    }
    const players = [{
      id: this.localId, name: this.localName, x: p.pos.x, y: p.pos.y, z: p.pos.z,
      yaw: p.yaw, pitch: p.pitch, vx: p.vel.x, vz: p.vel.z, crouched: p.crouched,
      health: p.health, alive: p.alive, score: this.game.score,
    }];
    for (const [id, remote] of this.remotePlayers) {
      const entry = this.players.get(id);
      const state = remote.toState(entry);
      if (entry) { entry.health = remote.health; entry.alive = remote.alive; }
      players.push(state);
    }
    return {
      type: 'snapshot', wave: this.game.waves.wave, totalWaves: this.game.waves.total,
      remaining: this.game.waves.remaining, score: this.game.score, kills: { ...this.game.kills }, players,
      flames,
      enemies: this.game.enemies.list.map((e) => ({
        id: e.netId, kind: e.kind, wave: e.wave, x: e.pos.x, y: e.pos.y, z: e.pos.z,
        hp: e.hp, maxHp: e.maxHp, alive: e.alive, dead: e.dead, deadT: e.deadT || 0,
        anim: e.networkAnimation?.() || { yaw: e.mesh.rotation.y },
      })),
    };
  }

  applySnapshot(snapshot) {
    this.game.score = Number(snapshot.score) || 0;
    this.game.kills = snapshot.kills || this.game.kills;
    this.game.waves.wave = Number(snapshot.wave) || 1;
    this.game.waves.total = Number(snapshot.totalWaves) || 0;
    this.game.waves.syncedRemaining = Math.max(0, Number(snapshot.remaining) || 0);
    for (const state of snapshot.players || []) {
      if (state.id === this.localId) {
        const wasAlive = this.game.player.alive;
        const oldHealth = this.game.player.health;
        const newHealth = Math.max(0, Number(state.health) || 0);
        if (newHealth < oldHealth) {
          this.game.ui.damageFlash(Math.min(1, (oldHealth - newHealth) / 20));
          this.game.sfx.hurt();
        }
        this.game.player.health = newHealth;
        this.game.player.alive = Boolean(state.alive);
        if (wasAlive && !this.game.player.alive) this.game.onPlayerDeath();
        if (!wasAlive && this.game.player.alive) this.game.player.respawn(new THREE.Vector3(state.x, state.y, state.z));
        this.players.set(state.id, { ...state, ready: true });
      } else {
        let remote = this.remotePlayers.get(state.id);
        if (!remote) {
          remote = new NetworkPlayer(this.game, state.id, state.name, new THREE.Vector3(state.x, state.y, state.z));
          this.remotePlayers.set(state.id, remote);
        }
        remote.applySnapshot(state);
        this.players.set(state.id, { ...state, ready: true });
      }
    }
    this.applyEnemySnapshot(snapshot.enemies || []);
    this.flameVisuals = new Map((snapshot.flames || []).filter((flame) => flame.id !== this.localId).map((flame) => [flame.id, flame]));
    this.refreshRoster();
  }

  simulateRemoteFlames(dt) {
    const activeSources = new Set();
    for (const [id, state] of this.remoteFlames) {
      const shooter = this.remotePlayers.get(id);
      if (!state.active || !shooter?.alive) continue;
      const source = `remote-${id}`;
      activeSources.add(source);
      const origin = shooter.eyePos;
      this.game.weapons.emitFlameJet(origin, state.direction, dt, source);
      this.game.weapons.applyFlameDamage(origin, state.direction, dt, id);
      this.game.sfx.setFlame(true, source);
    }
    for (const source of this.game.sfx.flameSources) {
      if (source.startsWith('remote-') && !activeSources.has(source)) {
        this.game.sfx.setFlame(false, source);
        this.game.weapons.flameSmokeTimers.delete(source);
      }
    }
  }

  renderRemoteFlames(dt) {
    const activeSources = new Set();
    for (const [id, state] of this.flameVisuals) {
      if (!state.active) continue;
      const source = `remote-${id}`;
      const origin = vec3(state.origin);
      const direction = vec3(state.direction).normalize();
      this.game.weapons.emitFlameJet(origin, direction, dt, source);
      activeSources.add(source);
      this.game.sfx.setFlame(true, source);
    }
    for (const source of this.game.sfx.flameSources) {
      if (source.startsWith('remote-') && !activeSources.has(source)) {
        this.game.sfx.setFlame(false, source);
        this.game.weapons.flameSmokeTimers.delete(source);
      }
    }
  }

  applyEnemySnapshot(states) {
    const seen = new Set();
    for (const state of states) {
      seen.add(state.id);
      let enemy = this.enemyReplicas.get(state.id);
      if (!enemy) {
        enemy = this.game.enemies.spawn(state.kind, new THREE.Vector3(state.x, state.y, state.z), state.wave || this.game.waves.wave);
        enemy.netId = state.id;
        enemy.isNetworkReplica = true;
        this.enemyReplicas.set(state.id, enemy);
      }
      enemy.networkTarget = new THREE.Vector3(state.x, state.y, state.z);
        enemy.networkAnim = state.anim || { yaw: 0 };
      enemy.hp = state.hp;
      enemy.maxHp = state.maxHp;
        if (state.dead && !enemy.dead) enemy.syncDeath(state);
        else if (state.dead) enemy.deadT = Math.max(enemy.deadT, Number(state.deadT) || 0);
        else {
        enemy.alive = Boolean(state.alive);
      }
    }
    for (const [id, enemy] of this.enemyReplicas) {
      if (seen.has(id)) continue;
      enemy.remove();
      const index = this.game.enemies.list.indexOf(enemy);
      if (index >= 0) this.game.enemies.list.splice(index, 1);
      this.enemyReplicas.delete(id);
    }
  }

  interpolateReplicas(dt) {
    for (const [id, remote] of this.remotePlayers) {
      const entry = this.players.get(id);
      if (entry) remote.avatar.update(dt, { ...entry, x: remote.pos.x, y: remote.pos.y, z: remote.pos.z, yaw: remote.yaw, vx: remote.vel.x, vz: remote.vel.z, crouched: remote.crouched, alive: remote.alive });
    }
    const alpha = 1 - Math.exp(-dt * 14);
    for (const enemy of this.enemyReplicas.values()) {
      if (!enemy.networkTarget) continue;
      enemy.pos.lerp(enemy.networkTarget, alpha);
      enemy.mesh.position.copy(enemy.pos);
      enemy.updateNetworkVisual?.(dt, enemy.networkAnim || {});
      if (enemy.bar) enemy.bar.set(enemy.hp / Math.max(1, enemy.maxHp), this.game.camera);
      if (enemy.dead) {
        enemy.deadT += dt;
        enemy.mesh.rotation.y += dt * 0.5;
      }
    }
  }

  handleRemoteShot(id, message) {
    const shooter = this.remotePlayers.get(id);
    const definition = WEAPONS.find((weapon) => weapon.id === message.weapon);
    if (!shooter?.alive || !definition) return;
    const paths = [];
    this.damageOwnerId = id;
    for (const directionValues of (message.directions || []).slice(0, 12)) {
      const direction = vec3(directionValues).normalize();
      const origin = shooter.eyePos.clone();
      const hits = definition.id === 'sniper'
        ? this.game.raycastShotMulti(origin, direction, definition.range, 2)
        : [this.game.raycastShot(origin, direction, definition.range)].filter(Boolean);
      if (!hits.length) {
        paths.push({ from: origin.toArray(), to: origin.clone().addScaledVector(direction, definition.range).toArray() });
      }
      hits.forEach((hit, index) => {
        paths.push({ from: origin.toArray(), to: hit.point.toArray() });
        if (hit.type === 'enemy') {
          const fall = 1 - definition.falloff * Math.min(1, hit.dist / definition.range);
          const penetration = definition.id === 'sniper' && index > 0 ? 0.62 : 1;
          hit.enemy.damage(definition.damage * fall * penetration * (hit.head ? 2.2 : 1), hit.point, direction, hit.head);
          this.game.effects.sparkBurst(hit.point, 7, direction.clone().negate());
        } else {
          this.game.effects.hole(hit.point, hit.normal);
          this.game.effects.dustBurst(hit.point, hit.normal, 5);
        }
      });
    }
    this.damageOwnerId = null;
    const shot = { type: 'shot', id, weapon: definition.id, paths };
    this.showRemoteShot(shot);
    this.broadcast(shot, id);
  }

  handleRemoteMelee(id, message) {
    const shooter = this.remotePlayers.get(id);
    if (!shooter?.alive) return;
    const origin = shooter.eyePos.clone();
    const direction = vec3(message.direction).normalize();
    const hitPoint = origin.clone().addScaledVector(direction, 2.35);
    this.damageOwnerId = id;
    for (const enemy of this.game.enemies.list) {
      if (!enemy.alive || (enemy.kind === 'drone' && enemy.pos.y > 4.3)) continue;
      const point = new THREE.Vector3(enemy.pos.x, enemy.pos.y + (enemy.kind === 'drone' ? -0.35 : 1.15), enemy.pos.z);
      const delta = point.clone().sub(origin);
      if (delta.length() <= 2.5 && direction.dot(delta.normalize()) > 0.76 && !this.game.world.segmentBlocked(origin, point)) {
        enemy.damage(120, point, direction, false);
        this.game.effects.sparkBurst(point, 12, direction.clone().negate(), 0xffc060);
      }
    }
    this.damageOwnerId = null;
    const shot = { type: 'shot', id, weapon: 'katana', paths: [{ from: origin.toArray(), to: hitPoint.toArray() }] };
    this.showRemoteShot(shot);
    this.broadcast(shot, id);
  }

  relayShot(weapon, paths) {
    if (!this.isHost) return;
    this.broadcast({ type: 'shot', id: this.localId, weapon, paths: paths.map(({ from, to }) => ({ from: from.toArray(), to: to.toArray() })) });
  }

  broadcastEnemyEvent(event) {
    if (this.isHost && this.roomState === 'playing') this.broadcast({ type: 'enemy-event', ...event });
  }

  applyEnemyEvent(message) {
    const position = Array.isArray(message.pos) ? vec3(message.pos) : null;
    if (message.event === 'dog-growl' && position) this.game.sfx.dogGrowl(position);
    else if (message.event === 'dog-bite' && position) {
      this.game.effects.sparkBurst(position, 10, null, 0xff7750);
      this.game.sfx.dogBite(Array.isArray(message.source) ? vec3(message.source) : position);
    } else if (message.event === 'sentry-shot' && Array.isArray(message.from) && Array.isArray(message.to)) {
      const from = vec3(message.from), to = vec3(message.to);
      this.game.effects.tracer(from, to, 0xffb45c);
      this.game.effects.flash(from, 26, 0.065, 0xffa64a, 9);
      this.game.sfx.sentryShot(position || from);
    }
  }

  sendShot(weapon, directions) {
    if (!this.isClient || !this.game.player.alive) return;
    this.sendTo(this.clientConn, { type: 'shot', weapon, directions: directions.map((v) => v.toArray()) });
  }

  sendMelee(direction) {
    if (this.isClient) this.sendTo(this.clientConn, { type: 'melee', direction: direction.toArray() });
    else if (this.isHost) {
      // O golpe local já é resolvido pela arma; este evento só é visualizado pelos outros.
      const origin = this.game.player.eyePos.clone();
      const end = origin.clone().addScaledVector(direction, 2.35);
      this.broadcast({ type: 'shot', id: this.localId, weapon: 'katana', paths: [{ from: origin.toArray(), to: end.toArray() }] });
    }
  }

  sendPickup(id, pickup) {
    if (this.isHost) this.sendTo(this.connections.get(id), { type: 'pickup', pickup });
  }

  showRemoteShot(message) {
    const avatar = this.remotePlayers.get(message.id)?.avatar;
    avatar?.showShot();
    if (message.weapon === 'katana') this.game.sfx.meleeSwing();
    else if (message.weapon) {
      this.game.sfx.shot(message.weapon);
      if (message.weapon === 'sniper') setTimeout(() => this.game.sfx.reloadStep('sniper', 'bolt'), 170);
    }
    for (const path of message.paths || []) {
      const from = vec3(path.from), to = vec3(path.to);
      this.game.effects.tracer(from, to, message.weapon === 'shotgun' ? 0xffcf80 : 0xffe0a0);
      this.game.effects.flash(from, message.weapon === 'shotgun' ? 32 : 18, 0.05);
    }
  }

  awardKill(ownerId, points) {
    const id = ownerId || this.localId;
    if (id === this.localId) this.game.score += points;
    else {
      const entry = this.players.get(id);
      if (entry) entry.score = (Number(entry.score) || 0) + points;
      const remote = this.remotePlayers.get(id);
      if (remote) remote.score = (Number(remote.score) || 0) + points;
    }
  }

  updateRosterHealth() {
    for (const [id, remote] of this.remotePlayers) {
      const entry = this.players.get(id);
      if (entry) { entry.health = remote.health; entry.alive = remote.alive; }
    }
    const local = this.players.get(this.localId);
    if (local && this.isHost) {
      local.health = this.game.player.health;
      local.alive = this.game.player.alive;
    }
  }

  getLivingPlayers() {
    return this.game.getPlayers().filter((player) => player.alive);
  }

  checkPartyWipe() {
    if (!this.isHost || this.roomState !== 'playing') return;
    this.updateRosterHealth();
    if (this.getLivingPlayers().length === 0) {
      this.game.onAllPlayersDead(true);
    }
  }

  refreshRoster() {
    this.game.ui?.renderCoopRoster?.(this);
  }

  sendTo(conn, data) {
    if (conn?.open) {
      try { conn.send(data); } catch (error) { console.warn('Falha ao enviar dados da sala:', error); }
    }
  }

  sendToAll(data, exceptId = null) {
    for (const [id, conn] of this.connections) {
      if (id !== exceptId) this.sendTo(conn, data);
    }
  }

  broadcast(data, exceptId = null) { this.sendToAll(data, exceptId); }

  failJoin(message) {
    if (!this._joinReject) return;
    clearTimeout(this._joinTimer);
    const reject = this._joinReject;
    this._joinResolve = null;
    this._joinReject = null;
    this.disconnect(true);
    reject(new Error(message));
  }

  handleConnectionLost() {
    if (this.roomState === 'idle') return;
    this.game.setNetworkError('Conexão perdida', true);
    this.disconnect(true);
    this.game.toMenu(true);
  }

  leaveRoom() {
    if (!this.active) return this.disconnect(false);
    if (this.isHost) {
      this.broadcast({ type: 'room-closed' });
      this.roomState = 'closing';
      this.closeTimer = setTimeout(() => this.disconnect(true), 180);
      return;
    }
    this.disconnect(true);
  }

  disconnect(clearAvatars = true) {
    this.suppressClose = true;
    clearTimeout(this.closeTimer);
    clearTimeout(this._joinTimer);
    for (const conn of this.connections.values()) {
      try { conn.close(); } catch {}
    }
    try { this.clientConn?.close(); } catch {}
    try { this.peer?.destroy(); } catch {}
    this.suppressClose = false;
    if (clearAvatars) {
      for (const remote of this.remotePlayers.values()) remote.avatar.remove();
      for (const avatar of this.avatars.values()) avatar.remove();
    }
    this.peer = null;
    this.role = null;
    this.roomState = 'idle';
    this.roomCode = '';
    this.localId = '';
    this.clientConn = null;
    this.connections.clear();
    this.players.clear();
    this.remotePlayers.clear();
    this.avatars.clear();
    this.enemyReplicas.clear();
    for (const source of this.game.sfx.flameSources) this.game.sfx.setFlame(false, source);
    this.remoteFlames.clear();
    this.flameVisuals.clear();
    this.sendTimer = 0;
    this.snapshotTimer = 0;
    this.closeTimer = 0;
    this.damageOwnerId = null;
    if (clearAvatars) this.game.ui?.renderCoopRoster?.(this);
  }

  resetLocalState() {
    this.disconnect();
    this.suppressClose = false;
  }
}
