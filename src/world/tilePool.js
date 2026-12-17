import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Creates a rounded rectangle THREE.Shape centered at (0, 0).
 */
function createRoundedRectShape(width, height, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/**
 * Creates a glowing hollow neon rim shape around a rounded rectangle.
 */
function createRoundedFrameShape(width, height, radius, thickness) {
  const outer = createRoundedRectShape(width + thickness, height + thickness, radius + thickness * 0.5);
  const inner = createRoundedRectShape(width - thickness * 0.6, height - thickness * 0.6, Math.max(0.05, radius - thickness * 0.3));
  outer.holes.push(inner);
  return outer;
}

/**
 * Object-pooled glowing floating tiles with neon rims, landing shockwave ripples,
 * and center star/diamond flash accents.
 */
export class TilePool {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.activeTiles = [];

    this.geometries = this._buildGeometries();
    this.diamondDecalGeo = new THREE.PlaneGeometry(0.62, 0.62);
    this.diamondDecalGeo.rotateX(-Math.PI / 2);
    this.diamondDecalGeo.rotateY(Math.PI / 4);

    // Pre-allocate tile pool
    for (let i = 0; i < GAME_CONFIG.TILE_POOL_SIZE; i++) {
      const tile = this._createTileInstance();
      tile.group.visible = false;
      this.scene.add(tile.group);
      this.pool.push(tile);
    }
  }

  _buildGeometries() {
    const map = {};
    const widths = [1, 2, 3];
    const len = GAME_CONFIG.TILE_LENGTH;
    const h = GAME_CONFIG.TILE_HEIGHT;

    widths.forEach((span) => {
      const w = span === 1 ? GAME_CONFIG.TILE_WIDTH : span * 2.35 - 0.15;
      const bodyShape = createRoundedRectShape(w, len, 0.28);
      const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
        depth: h,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      bodyGeo.rotateX(Math.PI / 2);

      const rimShape = createRoundedFrameShape(w, len, 0.28, 0.12);
      const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
        depth: 0.055,
        bevelEnabled: false,
      });
      rimGeo.rotateX(Math.PI / 2);

      const rippleShape = createRoundedFrameShape(w, len, 0.28, 0.08);
      const rippleGeo = new THREE.ShapeGeometry(rippleShape);
      rippleGeo.rotateX(-Math.PI / 2);

      map[span] = { w, len, bodyGeo, rimGeo, rippleGeo };
    });

    return map;
  }

  _createTileInstance() {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: GAME_CONFIG.COLORS.tileFill,
      emissive: GAME_CONFIG.COLORS.tileEmissive,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.45,
    });

    const rimMat = new THREE.MeshBasicMaterial({
      color: GAME_CONFIG.COLORS.tileRim,
    });

    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const decalMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const geo1 = this.geometries[1];
    const bodyMesh = new THREE.Mesh(geo1.bodyGeo, bodyMat);
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    const rimMesh = new THREE.Mesh(geo1.rimGeo, rimMat);
    rimMesh.position.y = 0.03;
    group.add(rimMesh);

    const rippleMesh = new THREE.Mesh(geo1.rippleGeo, rippleMat);
    rippleMesh.position.y = 0.035;
    rippleMesh.visible = false;
    group.add(rippleMesh);

    const decalMesh = new THREE.Mesh(this.diamondDecalGeo, decalMat);
    decalMesh.position.y = 0.04;
    decalMesh.visible = false;
    group.add(decalMesh);

    return {
      group,
      bodyMesh,
      rimMesh,
      rippleMesh,
      decalMesh,
      bodyMat,
      rimMat,
      rippleMat,
      decalMat,
      span: 1,
      x: 0,
      z: 0,
      width: GAME_CONFIG.TILE_WIDTH,
      length: GAME_CONFIG.TILE_LENGTH,
      hit: false,
      perfectHit: false,
      pulseTime: 0,
      bounceOffset: 0,
      isMilestone: false,
      active: false,
    };
  }

  acquire(x, z, span = 1, isMilestone = false) {
    const tile = this.pool.pop() || this._createTileInstance();
    if (!tile.group.parent) {
      this.scene.add(tile.group);
    }

    const cleanSpan = span === 2 || span === 3 ? span : 1;
    const g = this.geometries[cleanSpan];
    if (tile.span !== cleanSpan) {
      tile.bodyMesh.geometry = g.bodyGeo;
      tile.rimMesh.geometry = g.rimGeo;
      tile.rippleMesh.geometry = g.rippleGeo;
      tile.span = cleanSpan;
    }

    tile.x = x;
    tile.z = z;
    tile.width = g.w;
    tile.length = g.len;
    tile.hit = false;
    tile.perfectHit = false;
    tile.pulseTime = 0;
    tile.bounceOffset = 0;
    tile.isMilestone = isMilestone;
    tile.active = true;

    // Color styling (milestone/wide tiles get rich purple/lavender neon accent!)
    if (isMilestone || cleanSpan > 1) {
      tile.bodyMat.color.setHex(GAME_CONFIG.COLORS.tileWideFill);
      tile.bodyMat.emissive.setHex(0x5b21b6);
      tile.bodyMat.emissiveIntensity = 0.55;
      tile.rimMat.color.setHex(GAME_CONFIG.COLORS.tileWideRim);
    } else {
      tile.bodyMat.color.setHex(GAME_CONFIG.COLORS.tileFill);
      tile.bodyMat.emissive.setHex(GAME_CONFIG.COLORS.tileEmissive);
      tile.bodyMat.emissiveIntensity = 0.5;
      tile.rimMat.color.setHex(GAME_CONFIG.COLORS.tileRim);
    }

    tile.rippleMesh.visible = false;
    tile.rippleMesh.scale.set(1, 1, 1);
    tile.rippleMat.opacity = 0;

    tile.decalMesh.visible = false;
    tile.decalMat.opacity = 0;

    tile.group.position.set(x, GAME_CONFIG.TILE_TOP_Y, z);
    tile.group.visible = true;
    this.activeTiles.push(tile);
    return tile;
  }

  triggerHitEffect(tile, isPerfect) {
    tile.hit = true;
    tile.perfectHit = isPerfect;
    tile.pulseTime = 0.001;
    tile.bounceOffset = -0.14;

    tile.bodyMat.color.setHex(isPerfect ? 0x2563eb : GAME_CONFIG.COLORS.tileActiveFill);
    tile.bodyMat.emissive.setHex(isPerfect ? 0x38bdf8 : 0x1d4ed8);
    tile.bodyMat.emissiveIntensity = isPerfect ? 1.15 : 0.8;
    tile.rimMat.color.setHex(GAME_CONFIG.COLORS.tileActiveRim);

    tile.rippleMesh.visible = true;
    tile.rippleMesh.scale.set(1, 1, 1);
    tile.rippleMat.opacity = 0.95;

    if (isPerfect) {
      tile.decalMesh.visible = true;
      tile.decalMat.opacity = 0.95;
    }
  }

  update(dt) {
    for (let i = 0; i < this.activeTiles.length; i++) {
      const tile = this.activeTiles[i];
      if (tile.pulseTime > 0) {
        tile.pulseTime += dt;

        // Subtle vertical spring cushion on landing
        tile.bounceOffset += (0 - tile.bounceOffset) * Math.min(1, dt * 14);
        tile.group.position.y = GAME_CONFIG.TILE_TOP_Y + tile.bounceOffset;

        // Expanding neon ripple ring
        const p = Math.min(1, tile.pulseTime / 0.55);
        const s = 1 + p * 0.42;
        tile.rippleMesh.scale.set(s, 1, s);
        tile.rippleMat.opacity = (1 - p) * 0.9;
        if (p >= 1) {
          tile.rippleMesh.visible = false;
        }

        // Fade out center perfect flash slowly
        if (tile.decalMesh.visible) {
          const dp = Math.min(1, tile.pulseTime / 0.7);
          tile.decalMat.opacity = (1 - dp) * 0.9;
          if (dp >= 1) tile.decalMesh.visible = false;
        }
      }
    }
  }

  releaseBeforeZ(maxZ) {
    for (let i = this.activeTiles.length - 1; i >= 0; i--) {
      const tile = this.activeTiles[i];
      if (tile.z > maxZ) {
        this._releaseAtIndex(i);
      }
    }
  }

  releaseAll() {
    for (let i = this.activeTiles.length - 1; i >= 0; i--) {
      this._releaseAtIndex(i);
    }
  }

  _releaseAtIndex(index) {
    const tile = this.activeTiles[index];
    tile.active = false;
    tile.group.visible = false;
    this.activeTiles.splice(index, 1);
    this.pool.push(tile);
  }

  dispose() {
    Object.values(this.geometries).forEach((g) => {
      g.bodyGeo.dispose();
      g.rimGeo.dispose();
      g.rippleGeo.dispose();
    });
    this.diamondDecalGeo.dispose();
  }
}
