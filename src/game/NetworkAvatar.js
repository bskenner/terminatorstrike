import * as THREE from 'three';

const COLORS = [0x50c7b7, 0xd16c4c, 0x8c78d4, 0xc6a54a];

function colorFor(id) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

function makeNameTag(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(5, 10, 10, .78)';
  ctx.fillRect(4, 5, 504, 86);
  ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 5, 504, 86);
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name.slice(0, 18), 256, 48, 480);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(1.65, 0.31, 1);
  sprite.renderOrder = 5;
  return sprite;
}

export class NetworkAvatar {
  constructor(game, id, name) {
    this.game = game;
    this.id = id;
    this.color = colorFor(id);
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.walkPhase = 0;
    this.flashTime = 0;
    this.targetPosition = new THREE.Vector3();
    this.targetYaw = 0;

    const uniform = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.95, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x292c29, roughness: 1, flatShading: true });
    const armor = new THREE.MeshStandardMaterial({ color: 0x444a42, roughness: 0.9, flatShading: true });
    const skin = new THREE.MeshStandardMaterial({ color: 0x987e66, roughness: 1, flatShading: true });
    const makePart = (geometry, material, x, y, z, parent = this.body) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    makePart(new THREE.BoxGeometry(0.48, 0.62, 0.27), uniform, 0, 1.18, 0);
    makePart(new THREE.BoxGeometry(0.34, 0.38, 0.3), armor, 0, 1.53, -0.02);
    makePart(new THREE.IcosahedronGeometry(0.17, 0), skin, 0, 1.72, 0.015);
    makePart(new THREE.SphereGeometry(0.19, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.53), dark, 0, 1.82, 0);
    makePart(new THREE.BoxGeometry(0.23, 0.08, 0.21), armor, 0, 1.95, 0);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.13, 0.87, 0);
    this.body.add(this.leftLeg);
    makePart(new THREE.BoxGeometry(0.16, 0.55, 0.18), dark, 0, -0.25, 0, this.leftLeg);
    makePart(new THREE.BoxGeometry(0.18, 0.12, 0.29), armor, 0, -0.55, -0.04, this.leftLeg);
    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.13, 0.87, 0);
    this.body.add(this.rightLeg);
    makePart(new THREE.BoxGeometry(0.16, 0.55, 0.18), dark, 0, -0.25, 0, this.rightLeg);
    makePart(new THREE.BoxGeometry(0.18, 0.12, 0.29), armor, 0, -0.55, -0.04, this.rightLeg);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.3, 1.42, 0);
    this.body.add(this.leftArm);
    makePart(new THREE.BoxGeometry(0.15, 0.48, 0.16), uniform, 0, -0.21, 0, this.leftArm);
    makePart(new THREE.BoxGeometry(0.17, 0.13, 0.17), armor, 0, -0.44, -0.02, this.leftArm);
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.3, 1.42, 0);
    this.body.add(this.rightArm);
    makePart(new THREE.BoxGeometry(0.15, 0.44, 0.16), uniform, 0, -0.19, -0.04, this.rightArm);
    makePart(new THREE.BoxGeometry(0.12, 0.1, 0.48), dark, 0.03, -0.36, -0.25, this.rightArm);
    makePart(new THREE.BoxGeometry(0.42, 0.07, 0.07), armor, 0.03, -0.36, -0.49, this.rightArm);

    this.muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 5, 4),
      new THREE.MeshBasicMaterial({ color: 0xffdc78, transparent: true, opacity: 0.9 }),
    );
    this.muzzle.position.set(0.03, -0.36, -0.72);
    this.rightArm.add(this.muzzle);
    this.muzzle.visible = false;

    this.nameTag = makeNameTag(name, this.color);
    this.body.add(this.nameTag);
    this.nameTag.position.set(0, 2.35, 0);
    this.game.scene.add(this.group);
  }

  setName(name) {
    const old = this.nameTag;
    this.body.remove(old);
    old.material.map?.dispose();
    old.material.dispose();
    this.nameTag = makeNameTag(name, this.color);
    this.body.add(this.nameTag);
  }

  showShot() {
    this.flashTime = 0.09;
    this.muzzle.visible = true;
  }

  update(dt, state) {
    if (!state) return;
    this.targetPosition.set(state.x, state.y, state.z);
    this.targetYaw = Number(state.yaw) || 0;
    this.group.position.lerp(this.targetPosition, 1 - Math.exp(-dt * 14));
    let angle = this.group.rotation.y;
    let delta = THREE.MathUtils.euclideanModulo(this.targetYaw - angle + Math.PI, Math.PI * 2) - Math.PI;
    this.group.rotation.y = angle + delta * (1 - Math.exp(-dt * 14));
    const moving = Math.hypot(state.vx || 0, state.vz || 0) > 0.15;
    this.walkPhase += dt * (moving ? 8 : 2);
    const swing = moving ? Math.sin(this.walkPhase) * 0.34 : 0;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.45;
    this.rightArm.rotation.x = swing * 0.35;
    this.body.scale.y += ((state.crouched ? 0.68 : 1) - this.body.scale.y) * (1 - Math.exp(-dt * 10));
    this.nameTag.position.y += ((state.crouched ? 1.78 : 2.35) - this.nameTag.position.y) * (1 - Math.exp(-dt * 10));
    this.flashTime -= dt;
    if (this.flashTime <= 0) this.muzzle.visible = false;
    this.group.visible = state.alive !== false;
  }

  remove() {
    this.game.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const material of materials) {
          material.map?.dispose();
          material.dispose();
        }
      }
    });
  }
}
