// Cenário: campo de batalha com trincheiras conectadas, sacos de areia,
// barreiras, caixas, ouriços de aço e crateras. Também guarda colisões,
// raycast contra o cenário e o "flow field" usado pelos robôs para navegar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';

export const CELL = 2.5;
export const GRID = 40;
export const HALF = (GRID * CELL) / 2; // 50 m

// Legenda do mapa:
// '#' barranco de terra (parede da trincheira)  's' sacos de areia
// 'c' caixa  'C' pilha de caixas  'b' barreira de concreto (eixo X)
// 'B' barreira de concreto (eixo Z)  'x' ouriço de aço  '.' livre
function buildLayout() {
  const g = Array.from({ length: GRID }, () => Array(GRID).fill('.'));
  const set = (c, r, v) => { if (r >= 0 && r < GRID && c >= 0 && c < GRID) g[r][c] = v; };
  const h = (r, c0, c1, v = '#') => { for (let c = c0; c <= c1; c++) set(c, r, v); };
  const v = (c, r0, r1, val = '#') => { for (let r = r0; r <= r1; r++) set(c, r, val); };

  // limites
  h(0, 0, 39); h(39, 0, 39); v(0, 0, 39); v(39, 0, 39);
  v(1, 6, 33); v(38, 6, 33);

  // trincheira inimiga (norte): corredor nas linhas 7-8
  h(6, 2, 37); h(9, 3, 36);
  [5, 6, 33, 34].forEach((c) => set(c, 6, '.'));
  [9, 10, 19, 20, 29, 30].forEach((c) => set(c, 9, '.'));

  // trincheira do jogador (sul): corredor nas linhas 31-32
  h(30, 3, 36); h(33, 2, 37);
  [7, 8, 15, 16, 23, 24, 31, 32].forEach((c) => set(c, 30, '.'));
  [11, 12, 27, 28].forEach((c) => set(c, 33, '.'));

  // trincheiras de comunicação laterais (colunas 3-4 e 35-36)
  v(2, 6, 33); v(5, 9, 30); v(37, 6, 33); v(34, 9, 30);
  [15, 16, 23, 24].forEach((r) => { set(5, r, '.'); set(34, r, '.'); });

  // postos avançados no meio da terra de ninguém
  h(18, 11, 16); h(21, 11, 16); h(18, 23, 28); h(21, 23, 28);

  // sacos de areia
  h(13, 9, 12, 's'); h(13, 27, 30, 's'); h(26, 9, 12, 's'); h(26, 27, 30, 's');
  h(15, 17, 22, 's'); h(24, 17, 22, 's');
  set(3, 20, 's'); set(36, 19, 's'); set(10, 31, 's'); set(29, 32, 's'); set(14, 8, 's'); set(25, 7, 's');

  // caixas
  [[8, 11, 'c'], [9, 11, 'C'], [31, 11, 'c'], [30, 11, 'c'], [19, 19, 'C'], [20, 20, 'c'],
   [8, 22, 'c'], [31, 17, 'c'], [14, 27, 'c'], [25, 27, 'C'], [26, 27, 'c'], [24, 11, 'c'],
   [16, 36, 'c'], [24, 35, 'C'], [6, 36, 'c'], [33, 37, 'c'], [12, 3, 'c'], [27, 4, 'C'],
   [20, 32, 'c'], [4, 27, 'c'], [35, 12, 'c']].forEach(([c, r, t]) => set(c, r, t));

  // barreiras de concreto
  [[7, 17, 'b'], [32, 22, 'b'], [12, 16, 'B'], [27, 16, 'B'], [17, 28, 'b'], [22, 12, 'b'],
   [20, 2, 'b'], [19, 37, 'b'], [16, 22, 'B'], [23, 23, 'B']].forEach(([c, r, t]) => set(c, r, t));

  // ouriços de aço
  [[10, 23], [29, 14], [14, 12], [25, 25], [21, 27], [18, 10], [33, 26]].forEach(([c, r]) => set(c, r, 'x'));
  return g;
}

const CRATERS = [
  [15, 11, 3.2], [24, 14, 2.6], [9, 17, 2.8], [30, 20, 3.4], [19, 22, 2.4], [12, 28, 2.6],
  [27, 28, 2.2], [21, 16, 2.0], [7, 26, 2.4], [32, 12, 2.0], [17, 4, 3.0], [8, 37, 2.0],
];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.grid = buildLayout();
    this.colliders = [];
    this.cellColliders = Array.from({ length: GRID * GRID }, () => []);
    this.walk = new Uint8Array(GRID * GRID);
    this.flow = new Float64Array(GRID * GRID);
    this.flowTarget = -1;
    this.spawnPoints = [];
    this.playerSpawn = new THREE.Vector3(this.cx(20), 0, this.cz(36));
    this.blinkers = [];
    this._rand = TX.rng(1234);
    this.build();
  }

  cx(c) { return (c + 0.5) * CELL - HALF; }
  cz(r) { return (r + 0.5) * CELL - HALF; }
  colOf(x) { return Math.floor((x + HALF) / CELL); }
  rowOf(z) { return Math.floor((z + HALF) / CELL); }
  idx(c, r) { return r * GRID + c; }
  inside(c, r) { return c >= 0 && r >= 0 && c < GRID && r < GRID; }
  isWalkable(c, r) { return this.inside(c, r) && this.walk[this.idx(c, r)] === 1; }

  addCollider(c, r, minX, minY, minZ, maxX, maxY, maxZ) {
    const box = { min: new THREE.Vector3(minX, minY, minZ), max: new THREE.Vector3(maxX, maxY, maxZ) };
    this.colliders.push(box);
    this.cellColliders[this.idx(c, r)].push(box);
    return box;
  }

  build() {
    const r = this._rand;
    const scene = this.scene;
    const geo = { dirt: [], planks: [], sand: [], crate: [], concrete: [], metal: [] };
    const box = (w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      return g;
    };

    // ---- chão ----
    const groundMat = new THREE.MeshStandardMaterial({ map: TX.groundTexture(), roughness: 1, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const outerTex = TX.groundTexture();
    outerTex.repeat.set(120, 120);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700),
      new THREE.MeshStandardMaterial({ map: outerTex, color: 0x9a8f80, roughness: 1 }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.02;
    scene.add(outer);

    // ---- células ----
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        const t = this.grid[row][col];
        const x = this.cx(col), z = this.cz(row);
        const i = this.idx(col, row);
        this.walk[i] = t === '.' ? 1 : 0;
        if (t === '#') {
          const hgt = 2.15 + r() * 0.45;
          geo.dirt.push(box(CELL, hgt, CELL, x, hgt / 2, z));
          this.addCollider(col, row, x - CELL / 2, 0, z - CELL / 2, x + CELL / 2, hgt, z + CELL / 2);
          // revestimento de madeira e sacos de areia nas faces voltadas para áreas livres
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (const [dc, dr] of dirs) {
            const nc = col + dc, nr = row + dr;
            if (!this.inside(nc, nr) || this.grid[nr][nc] !== '.') continue;
            if (r() < 0.55) {
              const ph = 1.5 + r() * 0.4;
              if (dc !== 0) geo.planks.push(box(0.08, ph, CELL * 0.98, x + dc * (CELL / 2 + 0.04), ph / 2, z));
              else geo.planks.push(box(CELL * 0.98, ph, 0.08, x, ph / 2, z + dr * (CELL / 2 + 0.04)));
            }
            if (r() < 0.45) {
              for (let k = 0; k < 3; k++) {
                const off = (k - 1) * 0.8;
                const ex = dc !== 0 ? x + dc * (CELL / 2 - 0.35) : x + off;
                const ez = dc !== 0 ? z + off : z + dr * (CELL / 2 - 0.35);
                geo.sand.push(box(dc !== 0 ? 0.45 : 0.75, 0.28, dc !== 0 ? 0.75 : 0.45, ex, hgt + 0.12, ez, (r() - 0.5) * 0.2));
              }
            }
          }
        } else if (t === 's') {
          const alongX = (this.grid[row][col - 1] === 's' || this.grid[row][col + 1] === 's') ||
            !(this.grid[row - 1]?.[col] === 's' || this.grid[row + 1]?.[col] === 's');
          const len = CELL, dep = 1.3, hgt = 1.05;
          for (let layer = 0; layer < 3; layer++) {
            const n = 3;
            for (let k = 0; k < n; k++) {
              for (let d = 0; d < 2; d++) {
                const a = -len / 2 + (k + 0.5 + (layer % 2) * 0.25) * (len / n) - (layer % 2) * 0.2;
                const b = (d - 0.5) * 0.6;
                const bx = alongX ? x + a : x + b, bz = alongX ? z + b : z + a;
                geo.sand.push(box(alongX ? 0.8 : 0.58, 0.33, alongX ? 0.58 : 0.8, bx, 0.17 + layer * 0.33, bz, (r() - 0.5) * 0.15));
              }
            }
          }
          if (alongX) this.addCollider(col, row, x - len / 2, 0, z - dep / 2, x + len / 2, hgt, z + dep / 2);
          else this.addCollider(col, row, x - dep / 2, 0, z - len / 2, x + dep / 2, hgt, z + len / 2);
        } else if (t === 'c' || t === 'C') {
          const s = 1.8, hgt = 1.2;
          geo.crate.push(box(s, hgt, s, x, hgt / 2, z));
          this.addCollider(col, row, x - s / 2, 0, z - s / 2, x + s / 2, hgt, z + s / 2);
          if (t === 'C') {
            const s2 = 1.4, ox = (r() - 0.5) * 0.3, oz = (r() - 0.5) * 0.3;
            geo.crate.push(box(s2, 1.0, s2, x + ox, hgt + 0.5, z + oz));
            this.addCollider(col, row, x + ox - s2 / 2, hgt, z + oz - s2 / 2, x + ox + s2 / 2, hgt + 1.0, z + oz + s2 / 2);
          }
        } else if (t === 'b' || t === 'B') {
          const ry = t === 'B' ? Math.PI / 2 : 0;
          const L = 2.3;
          const parts = [box(L, 0.45, 0.8, 0, 0.225, 0), box(L, 0.85, 0.36, 0, 0.87, 0)];
          for (const p of parts) {
            p.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
            p.translate(x, 0, z);
            geo.concrete.push(p);
          }
          if (t === 'b') this.addCollider(col, row, x - L / 2, 0, z - 0.4, x + L / 2, 1.3, z + 0.4);
          else this.addCollider(col, row, x - 0.4, 0, z - L / 2, x + 0.4, 1.3, z + L / 2);
        } else if (t === 'x') {
          const beam = 1.9;
          geo.metal.push(box(0.14, 0.14, beam, x, 0.6, z, 0, 0.65, 0));
          geo.metal.push(box(0.14, 0.14, beam, x, 0.6, z, Math.PI / 2, 0.65, 0));
          geo.metal.push(box(0.14, beam, 0.14, x, 0.6, z, 0, 0, 0.65));
          this.addCollider(col, row, x - 0.75, 0, z - 0.75, x + 0.75, 1.25, z + 0.75);
        }
      }
    }

    // pontos de nascimento dos inimigos (área norte e laterais)
    const spawnCells = [[6, 3], [14, 2], [20, 4], [26, 2], [33, 3], [3, 3], [36, 4], [9, 4], [30, 5]];
    for (const [c, rr] of spawnCells) if (this.isWalkable(c, rr)) this.spawnPoints.push(new THREE.Vector3(this.cx(c), 0, this.cz(rr)));

    // ---- materiais ----
    const mats = {
      dirt: new THREE.MeshStandardMaterial({ map: TX.dirtTexture(), roughness: 1 }),
      planks: new THREE.MeshStandardMaterial({ map: TX.planksTexture(), roughness: 0.9 }),
      sand: new THREE.MeshStandardMaterial({ map: TX.sandbagTexture(), roughness: 1 }),
      crate: new THREE.MeshStandardMaterial({ map: TX.crateTexture(), roughness: 0.7, metalness: 0.2 }),
      concrete: new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), roughness: 0.95 }),
      metal: new THREE.MeshStandardMaterial({ map: TX.metalTexture(), roughness: 0.5, metalness: 0.7 }),
    };
    for (const k of Object.keys(geo)) {
      if (!geo[k].length) continue;
      const merged = mergeGeometries(geo[k], false);
      const mesh = new THREE.Mesh(merged, mats[k]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // ---- crateras (visuais, caminháveis) ----
    const craterMat = new THREE.MeshStandardMaterial({ map: TX.craterTexture(), transparent: true, depthWrite: false, roughness: 1 });
    const rimMat = new THREE.MeshStandardMaterial({ map: mats.dirt.map, color: 0x3e352a, roughness: 1 });
    for (const [c, rr, rad] of CRATERS) {
      const x = this.cx(c), z = this.cz(rr);
      const decal = new THREE.Mesh(new THREE.CircleGeometry(rad * 1.25, 28), craterMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, 0.015, z);
      decal.receiveShadow = true;
      scene.add(decal);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.35, 6, 22), rimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.scale.z = 0.35;
      rim.position.set(x, 0.02, z);
      rim.receiveShadow = true;
      scene.add(rim);
    }

    // ---- cenário distante (silhuetas) ----
    const ruinMat = new THREE.MeshStandardMaterial({ color: 0x3b3f40, roughness: 1 });
    const ruins = [];
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = 110 + r() * 150;
      const w = 6 + r() * 18, hh = 6 + r() * 30, dd = 6 + r() * 14;
      ruins.push(box(w, hh, dd, Math.cos(a) * d, hh / 2 - 1, Math.sin(a) * d, r() * 3));
    }
    scene.add(new THREE.Mesh(mergeGeometries(ruins, false), ruinMat));
    // torres de comunicação com luzes piscando
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x2b2f31, roughness: 0.8, metalness: 0.5 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
    for (const [tx, tz, th] of [[-75, -95, 42], [90, -70, 36], [-100, 60, 30], [70, 105, 48]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, th, 6), towerMat);
      t.position.set(tx, th / 2, tz);
      scene.add(t);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), lightMat.clone());
      l.position.set(tx, th + 0.6, tz);
      scene.add(l);
      this.blinkers.push(l);
    }
    // postes de iluminação de campo nas trincheiras (visibilidade)
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c0 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222628, metalness: 0.6, roughness: 0.6 });
    for (const [c, rr] of [[10, 31], [30, 31], [20, 7], [4, 20], [35, 20]]) {
      const x = this.cx(c), z = this.cz(rr);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 6), poleMat);
      pole.position.set(x + 1.0, 1.3, z + 1.0);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lampMat);
      lamp.position.set(x + 1.0, 2.65, z + 1.0);
      scene.add(lamp);
      const pl = new THREE.PointLight(0xffd9a0, 6, 12, 1.6);
      pl.position.copy(lamp.position);
      scene.add(pl);
    }
  }

  update(t) {
    const on = Math.sin(t * 3) > 0.6;
    for (const b of this.blinkers) b.material.color.setHex(on ? 0xff3020 : 0x401010);
  }

  // ---------- consultas de colisão ----------
  // Retorna colisores nas células próximas de (x, z).
  nearby(x, z, out, range = 1) {
    out.length = 0;
    const c0 = this.colOf(x), r0 = this.rowOf(z);
    for (let r = r0 - range; r <= r0 + range; r++) {
      for (let c = c0 - range; c <= c0 + range; c++) {
        if (!this.inside(c, r)) continue;
        const list = this.cellColliders[this.idx(c, r)];
        for (let k = 0; k < list.length; k++) out.push(list[k]);
      }
    }
    return out;
  }

  // Empurra um círculo (x,z,raio) para fora dos colisores que estão na faixa de altura [y0, y1].
  resolveCircle(pos, radius, y0, y1) {
    const list = this.nearby(pos.x, pos.z, this._tmpList || (this._tmpList = []));
    let hit = false;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.max.y <= y0 || b.min.y >= y1) continue;
      const cx = Math.max(b.min.x, Math.min(pos.x, b.max.x));
      const cz = Math.max(b.min.z, Math.min(pos.z, b.max.z));
      let dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      hit = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (radius - d);
        pos.z += (dz / d) * (radius - d);
      } else {
        // centro dentro da caixa: empurra pelo menor eixo
        const pl = pos.x - b.min.x, pr = b.max.x - pos.x, pb = pos.z - b.min.z, pf = b.max.z - pos.z;
        const m = Math.min(pl, pr, pb, pf);
        if (m === pl) pos.x = b.min.x - radius;
        else if (m === pr) pos.x = b.max.x + radius;
        else if (m === pb) pos.z = b.min.z - radius;
        else pos.z = b.max.z + radius;
      }
    }
    const lim = HALF - radius - 0.05;
    pos.x = Math.max(-lim, Math.min(lim, pos.x));
    pos.z = Math.max(-lim, Math.min(lim, pos.z));
    return hit;
  }

  canOccupy(pos, radius, height, feetClearance = 0.2) {
    const list = this.nearby(pos.x, pos.z, this._fitList || (this._fitList = []));
    const minY = pos.y + feetClearance, maxY = pos.y + height;
    const radiusSq = radius * radius;
    for (const box of list) {
      if (box.max.y <= minY || box.min.y >= maxY) continue;
      const x = Math.max(box.min.x, Math.min(pos.x, box.max.x));
      const z = Math.max(box.min.z, Math.min(pos.z, box.max.z));
      const dx = pos.x - x, dz = pos.z - z;
      if (dx * dx + dz * dz < radiusSq) return false;
    }
    return true;
  }

  // Altura do "chão" sob o círculo, considerando topos de objetos até maxY.
  groundAt(x, z, radius, maxY) {
    const list = this.nearby(x, z, this._tmpList2 || (this._tmpList2 = []));
    let gy = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.max.y > maxY) continue;
      if (x + radius * 0.7 < b.min.x || x - radius * 0.7 > b.max.x) continue;
      if (z + radius * 0.7 < b.min.z || z - radius * 0.7 > b.max.z) continue;
      if (b.max.y > gy) gy = b.max.y;
    }
    return gy;
  }

  // Raycast contra todas as caixas do cenário (método das "slabs").
  raycast(o, d, maxDist) {
    let best = maxDist, normal = null, axisBest = -1, signBest = 0;
    const cols = this.colliders;
    const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      let t1 = (b.min.x - o.x) * ix, t2 = (b.max.x - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), axis = 0;
      t1 = (b.min.y - o.y) * iy; t2 = (b.max.y - o.y) * iy;
      let ymin = Math.min(t1, t2);
      if (ymin > tmin) { tmin = ymin; axis = 1; }
      tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.min.z - o.z) * iz; t2 = (b.max.z - o.z) * iz;
      let zmin = Math.min(t1, t2);
      if (zmin > tmin) { tmin = zmin; axis = 2; }
      tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax < 0 || tmin > tmax) continue;
      if (tmin < 0) continue; // origem dentro da caixa: ignora
      if (tmin < best) { best = tmin; axisBest = axis; signBest = axis === 0 ? -Math.sign(d.x) : axis === 1 ? -Math.sign(d.y) : -Math.sign(d.z); }
    }
    // chão
    if (d.y < -1e-6) {
      const tg = -o.y / d.y;
      if (tg >= 0 && tg < best) { best = tg; axisBest = 1; signBest = 1; }
    }
    if (axisBest < 0) return null;
    normal = new THREE.Vector3(axisBest === 0 ? signBest : 0, axisBest === 1 ? signBest : 0, axisBest === 2 ? signBest : 0);
    return { dist: best, normal };
  }

  segmentBlocked(a, b) {
    const d = this._segD || (this._segD = new THREE.Vector3());
    d.subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return false;
    d.divideScalar(len);
    const hit = this.raycast(a, d, len - 0.05);
    return !!hit;
  }

  // ---------- navegação (flow field) ----------
  computeFlow(tc, tr) {
    const idx = this.idx(tc, tr);
    if (idx === this.flowTarget) return;
    this.flowTarget = idx;
    const F = this.flow;
    F.fill(Infinity);
    if (!this.inside(tc, tr)) return;
    // heap binário simples
    const heap = [];
    const push = (i, d) => {
      heap.push([d, i]);
      let k = heap.length - 1;
      while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let k = 0;
        for (;;) {
          const l = 2 * k + 1, rr = l + 1; let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr;
          if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
        }
      }
      return top;
    };
    F[idx] = 0;
    push(idx, 0);
    const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length) {
      const [d, i] = pop();
      if (d > F[i]) continue;
      const c = i % GRID, r = (i / GRID) | 0;
      for (const [dc, dr, cost] of N) {
        const nc = c + dc, nr = r + dr;
        if (!this.isWalkable(nc, nr)) continue;
        if (dc && dr && (!this.isWalkable(c + dc, r) || !this.isWalkable(c, r + dr))) continue;
        const ni = this.idx(nc, nr), nd = d + cost;
        if (nd < F[ni]) { F[ni] = nd; push(ni, nd); }
      }
    }
  }

  // Próximo ponto de destino seguindo o flow field a partir de pos.
  flowTargetFrom(pos, out) {
    const c = this.colOf(pos.x), r = this.rowOf(pos.z);
    if (!this.inside(c, r)) return false;
    let best = this.flow[this.idx(c, r)], bc = -1, br = -1;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = c + dc, nr = r + dr;
        if (!this.isWalkable(nc, nr)) continue;
        if (dc && dr && (!this.isWalkable(c + dc, r) || !this.isWalkable(c, r + dr))) continue;
        const f = this.flow[this.idx(nc, nr)];
        if (f < best) { best = f; bc = nc; br = nr; }
      }
    }
    if (bc < 0) return false;
    out.set(this.cx(bc), 0, this.cz(br));
    return true;
  }

  // Verifica se é possível andar em linha reta (no grid) entre a e b.
  gridLineWalkable(a, b, radius = 0.6) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.6);
    const px = -dz / (len || 1) * radius, pz = dx / (len || 1) * radius;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, x = a.x + dx * t, z = a.z + dz * t;
      if (!this.isWalkable(this.colOf(x + px), this.rowOf(z + pz))) return false;
      if (!this.isWalkable(this.colOf(x - px), this.rowOf(z - pz))) return false;
    }
    return true;
  }
}
