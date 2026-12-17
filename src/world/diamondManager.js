import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Object-pooled floating golden diamonds with rotation, bobbing, and collection detection.
 */
export class DiamondManager {
  constructor(scene, particleSystem, audioManager) {
    this.scene = scene;
    this.particleSystem = particleSystem;
    this.audio = audioManager;

    this.pool = [];
    this.activeDiamonds = [];

    // Faceted elongated diamond shape
    this.gemGeo = new THREE.OctahedronGeometry(0.36, 0);
    this.gemGeo.scale(0.85, 1.35, 0.85);

    this.gemMat = new THREE.MeshStandardMaterial({
      color: GAME_CONFIG.COLORS.diamondColor,
      emissive: GAME_CONFIG.COLORS.diamondEmissive,
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.45,
    });

    this.ringGeo = new THREE.RingGeometry(0.42, 0.5, 20);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < GAME_CONFIG.DIAMOND_POOL_SIZE; i++) {
      const group = new THREE.Group();
      const gem = new THREE.Mesh(this.gemGeo, this.gemMat);
      gem.castShadow = true;
      group.add(gem);

      const aura = new THREE.Mesh(this.ringGeo, this.ringMat);
      aura.rotation.x = Math.PI / 2;
      aura.position.y = -0.35;
      group.add(aura);

      group.visible = false;
      this.scene.add(group);

      this.pool.push({
        group,
        gem,
        aura,
        baseY: 0.95,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  spawn(x, y, z) {
    const item = this.pool.pop();
    if (!item) return null;
    item.baseY = y;
    item.phase = Math.random() * Math.PI * 2;
    item.group.position.set(x, y, z);
    item.group.visible = true;
    this.activeDiamonds.push(item);
    return item;
  }

  update(dt, elapsedTime, playerPos, onCollect) {
    const r = GAME_CONFIG.DIAMOND_COLLECT_RADIUS;
    const playerCenterY = playerPos.y + 0.65;

    for (let i = this.activeDiamonds.length - 1; i >= 0; i--) {
      const d = this.activeDiamonds[i];
      d.gem.rotation.y += dt * 3.0;
      const bob = Math.sin(elapsedTime * 3.8 + d.phase) * 0.14;
      d.group.position.y = d.baseY + bob;
      d.aura.scale.setScalar(0.92 + Math.sin(elapsedTime * 4.5 + d.phase) * 0.12);

      // Check 3D distance against player center
      const dx = playerPos.x - d.group.position.x;
      const dy = playerCenterY - d.group.position.y;
      const dz = playerPos.z - d.group.position.z;
      if (dx * dx + dy * dy + dz * dz <= r * r) {
        this.particleSystem.emitDiamondBurst(
          d.group.position.x,
          d.group.position.y,
          d.group.position.z
        );
        this.audio.playDiamond();
        this._releaseAtIndex(i);
        if (onCollect) onCollect();
      }
    }
  }

  releaseBeforeZ(maxZ) {
    for (let i = this.activeDiamonds.length - 1; i >= 0; i--) {
      if (this.activeDiamonds[i].group.position.z > maxZ) {
        this._releaseAtIndex(i);
      }
    }
  }

  releaseAll() {
    for (let i = this.activeDiamonds.length - 1; i >= 0; i--) {
      this._releaseAtIndex(i);
    }
  }

  _releaseAtIndex(index) {
    const d = this.activeDiamonds[index];
    d.group.visible = false;
    this.activeDiamonds.splice(index, 1);
    this.pool.push(d);
  }

  dispose() {
    this.gemGeo.dispose();
    this.gemMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
