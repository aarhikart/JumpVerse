import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Object-pooled 3D particle burst system for diamond collection & tile landing sparks.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.active = [];

    this.geometry = new THREE.OctahedronGeometry(0.11, 0);

    for (let i = 0; i < GAME_CONFIG.PARTICLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.pool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.45,
        rotSpeed: 8,
      });
    }
  }

  _spawn(x, y, z, vx, vy, vz, colorHex, maxLife = 0.45, scale = 1) {
    const p = this.pool.pop();
    if (!p) return;

    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale);
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 1;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.rotSpeed = (Math.random() - 0.5) * 14;
    p.mesh.visible = true;
    this.active.push(p);
  }

  emitDiamondBurst(x, y, z) {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 2.4 + Math.random() * 2.8;
      this._spawn(
        x,
        y,
        z,
        Math.cos(angle) * speed,
        2.2 + Math.random() * 3.0,
        Math.sin(angle) * speed,
        i % 2 === 0 ? 0xfacc15 : 0xfef08a,
        0.5,
        1.15
      );
    }
  }

  emitLandingBurst(x, y, z, colorHex = 0x67e8f9, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 2.2 + Math.random() * 2.6;
      this._spawn(
        x,
        y,
        z,
        Math.cos(angle) * speed,
        1.0 + Math.random() * 2.0,
        Math.sin(angle) * speed,
        colorHex,
        0.38,
        0.85
      );
    }
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.mesh.visible = false;
        this.active.splice(i, 1);
        this.pool.push(p);
        continue;
      }

      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * dt;
      p.mat.opacity = 1 - t;
      p.mesh.scale.setScalar(Math.max(0.01, (1 - t) * 1.05));
    }
  }

  clear() {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.mesh.visible = false;
      this.active.splice(i, 1);
      this.pool.push(p);
    }
  }

  dispose() {
    this.geometry.dispose();
    this.pool.forEach((p) => p.mat.dispose());
    this.active.forEach((p) => p.mat.dispose());
  }
}
