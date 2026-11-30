// Texturas geradas por código (canvas). Nenhum arquivo de imagem externo.
import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(c, repeatX = 1, repeatY = 1) {
  const pixel = canvas(Math.max(32, Math.round(c.width / 4)), Math.max(32, Math.round(c.height / 4)));
  pixel.getContext('2d').drawImage(c, 0, 0, pixel.width, pixel.height);
  const t = new THREE.CanvasTexture(pixel);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 1;
  return t;
}

function speckle(ctx, w, h, r, count, colors, size = [1, 3]) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = size[0] + r() * (size[1] - size[0]);
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

export function groundTexture() {
  const c = canvas(256, 256), x = c.getContext('2d'), r = rng(7);
  x.fillStyle = '#75634b';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 30);
    const px = r() * 256, py = r() * 256;
    g.addColorStop(0, r() > 0.5 ? 'rgba(40,32,24,0.35)' : 'rgba(120,104,80,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.translate(px, py); x.fillStyle = g; x.fillRect(-30, -30, 60, 60); x.restore();
  }
  speckle(x, 256, 256, r, 2600, ['#594a36', '#806c4f', '#907a5b', '#493b2c', '#9a835f'], [1, 3]);
  // marcas de esteiras
  x.strokeStyle = 'rgba(30,25,20,0.25)';
  x.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const y0 = 60 + k * 120;
    for (let i = 0; i < 256; i += 8) { x.beginPath(); x.moveTo(i, y0); x.lineTo(i + 4, y0 + 14); x.stroke(); }
  }
  return finish(c, 24, 24);
}

export function dirtTexture() {
  const c = canvas(256, 256), x = c.getContext('2d'), r = rng(11);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#927750');
  g.addColorStop(1, '#5c4933');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, r, 3000, ['#51402d', '#987d56', '#705a3d', '#a58a61', '#3d3023'], [1, 4]);
  // pedras
  for (let i = 0; i < 40; i++) {
    x.fillStyle = r() > 0.5 ? '#7d7466' : '#5c554b';
    x.beginPath();
    x.ellipse(r() * 256, r() * 256, 2 + r() * 5, 2 + r() * 3, r() * 3, 0, Math.PI * 2);
    x.fill();
  }
  // camadas horizontais
  x.strokeStyle = 'rgba(30,24,18,0.25)';
  for (let i = 0; i < 9; i++) {
    x.lineWidth = 1 + r() * 2;
    x.beginPath();
    let y = r() * 256;
    x.moveTo(0, y);
    for (let px = 0; px <= 256; px += 16) { y += (r() - 0.5) * 6; x.lineTo(px, y); }
    x.stroke();
  }
  return finish(c);
}

export function planksTexture() {
  const c = canvas(256, 256), x = c.getContext('2d'), r = rng(23);
  for (let i = 0; i < 8; i++) {
    const shade = 70 + Math.floor(r() * 30);
    x.fillStyle = `rgb(${shade + 20},${shade},${shade - 25})`;
    x.fillRect(i * 32, 0, 32, 256);
    x.strokeStyle = 'rgba(0,0,0,0.25)';
    for (let k = 0; k < 6; k++) {
      x.beginPath(); const px = i * 32 + 4 + r() * 24; x.moveTo(px, 0);
      x.bezierCurveTo(px + 4, 80, px - 4, 170, px + r() * 4, 256); x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,0.5)';
    x.fillRect(i * 32, 0, 2, 256);
  }
  x.fillStyle = '#3a3a3a';
  for (const y of [30, 226]) for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 32 + 16, y, 2.5, 0, 7); x.fill(); }
  return finish(c);
}

export function sandbagTexture() {
  const c = canvas(256, 128), x = c.getContext('2d'), r = rng(31);
  x.fillStyle = '#a28b62';
  x.fillRect(0, 0, 256, 128);
  speckle(x, 256, 128, r, 2500, ['#8d7652', '#b09a6d', '#796446', '#bda779'], [1, 2]);
  // trama do tecido
  x.strokeStyle = 'rgba(60,50,35,0.25)';
  for (let i = 0; i < 256; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); }
  for (let i = 0; i < 128; i += 4) { x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  x.strokeStyle = 'rgba(40,32,22,0.6)';
  x.lineWidth = 3;
  x.beginPath(); x.moveTo(30, 0); x.lineTo(30, 128); x.moveTo(226, 0); x.lineTo(226, 128); x.stroke();
  return finish(c);
}

export function crateTexture() {
  const c = canvas(256, 256), x = c.getContext('2d'), r = rng(41);
  x.fillStyle = '#3f4a3a';
  x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, r, 1500, ['#36412f', '#4a5644', '#333d2d'], [1, 3]);
  x.strokeStyle = '#262e22';
  x.lineWidth = 16;
  x.strokeRect(8, 8, 240, 240);
  x.lineWidth = 10;
  x.beginPath(); x.moveTo(16, 16); x.lineTo(240, 240); x.stroke();
  // faixa de identificação
  x.fillStyle = '#ffb627';
  x.fillRect(24, 110, 208, 36);
  x.fillStyle = '#1b1b1b';
  x.font = 'bold 26px monospace';
  x.textAlign = 'center';
  x.fillText('TS-SUP 07', 128, 138);
  x.fillStyle = '#9aa391';
  for (const [px, py] of [[16, 16], [240, 16], [16, 240], [240, 240]]) { x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); }
  return finish(c);
}

export function concreteTexture() {
  const c = canvas(256, 128), x = c.getContext('2d'), r = rng(53);
  x.fillStyle = '#8d8f8a';
  x.fillRect(0, 0, 256, 128);
  speckle(x, 256, 128, r, 3000, ['#7c7e79', '#9a9c97', '#6f716c', '#a7a9a4'], [1, 2]);
  // faixas de perigo
  for (let i = -32; i < 256; i += 32) {
    x.fillStyle = '#e0a020';
    x.beginPath(); x.moveTo(i, 70); x.lineTo(i + 16, 70); x.lineTo(i + 32, 92); x.lineTo(i + 16, 92); x.fill();
    x.fillStyle = '#1e1e1e';
    x.beginPath(); x.moveTo(i + 16, 70); x.lineTo(i + 32, 70); x.lineTo(i + 48, 92); x.lineTo(i + 32, 92); x.fill();
  }
  x.fillStyle = 'rgba(40,30,20,0.35)';
  x.fillRect(0, 110, 256, 18);
  return finish(c);
}

export function metalTexture() {
  const c = canvas(128, 128), x = c.getContext('2d'), r = rng(61);
  x.fillStyle = '#554c3f';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.05})`; x.fillRect(0, i, 128, 1); }
  speckle(x, 128, 128, r, 300, ['#806044', '#92704c', '#393a36'], [1, 4]);
  return finish(c);
}

export function craterTexture() {
  const c = canvas(256, 256), x = c.getContext('2d'), r = rng(71);
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(20,16,12,0.95)');
  g.addColorStop(0.45, 'rgba(45,36,27,0.85)');
  g.addColorStop(0.75, 'rgba(85,72,55,0.55)');
  g.addColorStop(1, 'rgba(90,78,60,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const a = r() * Math.PI * 2, d = 40 + r() * 80;
    x.fillStyle = `rgba(${30 + r() * 40},${25 + r() * 30},${20 + r() * 20},${0.4 + r() * 0.4})`;
    x.fillRect(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 4, 2 + r() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function skyTexture() {
  const c = canvas(16, 512), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#26394a');
  g.addColorStop(0.42, '#667b82');
  g.addColorStop(0.62, '#c5a47d');
  g.addColorStop(0.72, '#e1b478');
  g.addColorStop(1, '#66513c');
  x.fillStyle = g;
  x.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function softDotTexture() {
  const c = canvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function smokeTexture() {
  const c = canvas(128, 128), x = c.getContext('2d'), r = rng(97);
  for (let i = 0; i < 18; i++) {
    const px = 40 + r() * 48, py = 40 + r() * 48, rad = 20 + r() * 26;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

export function flashTexture() {
  const c = canvas(128, 128), x = c.getContext('2d');
  x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 60);
  g.addColorStop(0, 'rgba(255,255,230,1)');
  g.addColorStop(0.25, 'rgba(255,210,120,0.9)');
  g.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = g;
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3);
    x.beginPath(); x.moveTo(0, -8); x.lineTo(60, 0); x.lineTo(0, 8); x.fill();
  }
  x.beginPath(); x.arc(0, 0, 26, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
}

export function holeTexture() {
  const c = canvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,8,6,0.95)');
  g.addColorStop(0.35, 'rgba(25,20,15,0.8)');
  g.addColorStop(1, 'rgba(30,25,20,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
