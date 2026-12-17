import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Handles tile landing/support checks and precision evaluation (PERFECT vs GREAT).
 */
export class CollisionSystem {
  constructor(tilePool, particleSystem) {
    this.tilePool = tilePool;
    this.particleSystem = particleSystem;
  }

  /**
   * Checks whether the player is supported by or landing on any active tile.
   * Returns { landedTile, isPerfect, supported }.
   */
  resolveTileSupport(player, prevY) {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const topY = GAME_CONFIG.TILE_TOP_Y;
    const pad = GAME_CONFIG.TILE_EDGE_FORGIVENESS;

    const tiles = this.tilePool.activeTiles;
    let supportingTile = null;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const halfW = tile.width * 0.5 + pad;
      const halfL = tile.length * 0.5 + pad;

      if (Math.abs(px - tile.x) <= halfW && Math.abs(pz - tile.z) <= halfL) {
        supportingTile = tile;
        break;
      }
    }

    // If player was grounded and stepped off the tile edge -> start falling
    if (player.isGrounded && !supportingTile) {
      player.isGrounded = false;
      return { landedTile: null, isPerfect: false, supported: false };
    }

    // If player is falling and crosses the tile top plane -> land on tile!
    if (!player.isGrounded && player.velocity.y <= 0 && supportingTile) {
      if (prevY >= topY - 0.35 && py <= topY + 0.14) {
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

    // Running smoothly across a multi-tile runway without jumping
    if (player.isGrounded && supportingTile && !supportingTile.hit) {
      this.tilePool.triggerHitEffect(supportingTile, false);
      return {
        landedTile: supportingTile,
        firstHit: true,
        isPerfect: false,
        supported: true,
      };
    }

    return { landedTile: null, firstHit: false, isPerfect: false, supported: Boolean(supportingTile) };
  }
}
