// Teclado, mouse e captura do ponteiro (pointer lock).
export class Input {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = [false, false, false];
    this.locked = false;
    this.everLocked = false;
    this.sway = { x: 0, y: 0 };
    this._swayOut = { x: 0, y: 0 };
    this.wheelDelta = 0;
    this.wheelCooldown = 0;

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse = [false, false, false];
      this.wheelDelta = 0;
      game.weapons?.setTrigger(false);
    });
    document.addEventListener('mousedown', (e) => this.onMouse(e, true));
    document.addEventListener('mouseup', (e) => this.onMouse(e, false));
    document.addEventListener('mousemove', (e) => this.onMove(e));
    document.addEventListener('contextmenu', (e) => { if (game.state === 'playing') e.preventDefault(); });
    document.addEventListener('wheel', (e) => {
      if (game.state !== 'playing') return;
      const scale = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
      this.wheelDelta = Math.max(-200, Math.min(200, this.wheelDelta + e.deltaY * scale));
      const now = performance.now();
      if (Math.abs(this.wheelDelta) < 100 || now < this.wheelCooldown) return;
      const dir = Math.sign(this.wheelDelta);
      game.weapons.cycle(dir);
      this.wheelDelta -= dir * 100;
      this.wheelCooldown = now + 250;
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => this.onLockChange());
    document.addEventListener('pointerlockerror', () => game.onLockError());
    canvas.addEventListener('click', () => {
      if (game.state === 'playing' && !this.locked) this.requestLock();
    });
  }

  key(code) { return this.keys.has(code); }

  onKey(e, down) {
    const g = this.game;
    if (g.state !== 'playing') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (down) {
      if (!this.keys.has(e.code)) {
        if (e.code === 'KeyR') g.weapons.startReload();
        else if (e.code.startsWith('Digit')) {
          const n = parseInt(e.code.slice(5), 10);
          if (n >= 1 && n <= 4) g.weapons.select(n - 1);
        } else if (e.code === 'KeyP') g.pause();
      }
      this.keys.add(e.code);
    } else this.keys.delete(e.code);
  }

  onMouse(e, down) {
    const g = this.game;
    if (e.button > 2) return;
    if (g.state !== 'playing') { if (!down) this.mouse[e.button] = false; return; }
    if (down && !this.locked) return; // primeiro clique só captura o mouse
    this.mouse[e.button] = down;
    if (e.button === 0) g.weapons.setTrigger(down);
  }

  onMove(e) {
    if (!this.locked || this.game.state !== 'playing') return;
    let dx = e.movementX || 0, dy = e.movementY || 0;
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; // ignora saltos do navegador
    this.game.player.look(dx, dy);
    this.sway.x += dx;
    this.sway.y += dy;
  }

  consumeSway() {
    this._swayOut.x = this.sway.x;
    this._swayOut.y = this.sway.y;
    this.sway.x = this.sway.y = 0;
    return this._swayOut;
  }

  requestLock() {
    try {
      const r = this.canvas.requestPointerLock();
      if (r && typeof r.catch === 'function') r.catch(() => this.game.onLockError());
    } catch {
      this.game.onLockError();
    }
  }

  onLockChange() {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) this.everLocked = true;
    this.game.ui.setLockHint(!this.locked && this.game.state === 'playing');
    if (was && !this.locked) {
      this.keys.clear();
      this.mouse = [false, false, false];
      this.game.weapons.setTrigger(false);
      if (this.game.state === 'playing') this.game.pause();
    }
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
