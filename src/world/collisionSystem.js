import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Handles accurate rounded-rectangle vs circular-footprint tile collision
 * and landing precision evaluation (PERFECT vs GREAT).
 */
export class CollisionSystem {
  constructor(tilePool, particleSystem) {
    this.tilePool = tilePool;
    this.particleSystem = particleSystem;
  }

  /**
   * Checks whether the player's circular landing footprint overlaps the visible
   * rounded-rectangle surface (body + neon rim) of a tile.
   */
  _isOverlappingTile(px, pz, tile) {
    const rim = GAME_CONFIG.TILE_RIM_HALF_EXTENT;
    const cornerR = GAME_CONFIG.TILE_CORNER_RADIUS;
    const footR = GAME_CONFIG.PLAYER_FOOT_RADIUS;

    const halfW = tile.width * 0.5 + rim;
    const halfL = tile.length * 0.5 + rim;

    const innerHalfW = Math.max(0, halfW - cornerR);
    const innerHalfL = Math.max(0, halfL - cornerR);

    const dx = Math.max(0, Math.abs(px - tile.x) - innerHalfW);
    const dz = Math.max(0, Math.abs(pz - tile.z) - innerHalfL);

    const maxAllowedDist = cornerR + footR;
    return dx * dx + dz * dz <= maxAllowedDist * maxAllowedDist;
  }

  /**
   * Finds the tile best supporting the player at (px, pz), preferring closest center
   * when footprints overlap two adjacent tiles simultaneously.
   */
  _findSupportingTile(px, pz) {
    const tiles = this.tilePool.activeTiles;
    let bestTile = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (this._isOverlappingTile(px, pz, tile)) {
        const dx = px - tile.x;
        const dz = pz - tile.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTile = tile;
        }
      }
    }
    return bestTile;
  }

  /**
   * Checks whether the player is supported by or landing on any active tile.
   * Returns { landedTile, firstHit, isPerfect, supported }.
   */
  resolveTileSupport(player, prevY) {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const topY = GAME_CONFIG.TILE_TOP_Y;

    const supportingTile = this._findSupportingTile(px, pz);

    // Stay grounded while supported; only start falling if genuinely unsupported
    if (player.isGrounded) {
      if (!supportingTile) {
        player.isGrounded = false;
        return { landedTile: null, firstHit: false, isPerfect: false, supported: false };
      }
      return { landedTile: null, firstHit: false, isPerfect: false, supported: true };
    }

    // Airborne & descending across the tile top plane -> accurate landing!
    if (!player.isGrounded && player.velocity.y <= 0 && supportingTile) {
      if (prevY >= topY - 0.24 && py <= topY + 0.1) {
        const distFromCenter = Math.hypot(px - supportingTile.x, pz - supportingTile.z);
        const isPerfect =
          supportingTile.span === 1
            ? distFromCenter <= GAME_CONFIG.TILE_PERFECT_RADIUS
            : Math.abs(pz - supportingTile.z) <= GAME_CONFIG.TILE_PERFECT_RADIUS;

        const firstHit = !supportingTile.hit;
        this.tilePool.triggerHitEffect(supportingTile, isPerfect);

        if (this.particleSystem) {
          this.particleSystem.emitLandingBurst(
            px,
            topY + 0.08,
            pz,
            isPerfect ? 0x67e8f9 : 0x60a5fa,
            isPerfect ? 14 : 7
          );
        }

        return {
          landedTile: supportingTile,
          firstHit,
          isPerfect,
          supported: true,
        };
      }
    }

    return {
      landedTile: null,
      firstHit: false,
      isPerfect: false,
      supported: Boolean(supportingTile),
    };
  }
}
