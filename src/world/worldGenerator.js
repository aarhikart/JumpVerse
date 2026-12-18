import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Endless procedural pathway generator with curated fair patterns,
 * progressive gap/lane challenge, and collectible diamond placement.
 */
export class WorldGenerator {
  constructor(tilePool, diamondManager) {
    this.tilePool = tilePool;
    this.diamondManager = diamondManager;
    this.nextSpawnZ = 0;
    this.lastLaneIndex = 1; // 0 = left, 1 = center, 2 = right
    this.stepCount = 0;
  }

  reset() {
    this.tilePool.releaseAll();
    this.diamondManager.releaseAll();
    this.nextSpawnZ = 0;
    this.lastLaneIndex = 1;
    this.stepCount = 0;

    // Safe starting runway: 3-wide platform + spaced hops so every jump lands cleanly
    const startTile = this.tilePool.acquire(0, 0, 3, true);
    this.tilePool.triggerHitEffect(startTile, false);
    this.tilePool.acquire(0, -3.55, 3, false);
    this.tilePool.acquire(0, -7.15, 1, false);
    this.nextSpawnZ = -10.8;

    this.generateAhead(0, 0);
  }

  generateAhead(playerZ, currentScore) {
    const targetZ = playerZ - GAME_CONFIG.SPAWN_AHEAD_DISTANCE;
    while (this.nextSpawnZ > targetZ) {
      this._spawnNextPattern(currentScore);
    }

    // Cleanup tiles & diamonds far behind the player
    const recycleZ = playerZ + GAME_CONFIG.DESPAWN_BEHIND_DISTANCE;
    this.tilePool.releaseBeforeZ(recycleZ);
    this.diamondManager.releaseBeforeZ(recycleZ);
  }

  _spawnNextPattern(currentScore) {
    const difficulty = Math.min(1, currentScore / 650);
    const lanes = GAME_CONFIG.LANE_POSITIONS;

    // Fair tile-to-tile spacing reachable with standard tap jump (3.75u) and long hold jump (~5.1u)
    const baseGap = 1.35 + difficulty * 0.9; // center-to-center ~3.60 to 4.50
    const stepDistance = GAME_CONFIG.TILE_LENGTH + baseGap;

    this.stepCount += 1;

    // Milestone wide glowing bridge platform every 18 steps
    if (this.stepCount % 18 === 0) {
      this.tilePool.acquire(0, this.nextSpawnZ, 3, true);
      // Row of 3 celebratory diamonds across the milestone bridge
      for (let i = 0; i < 3; i++) {
        if (Math.random() < 0.7) {
          this.diamondManager.spawn(lanes[i], GAME_CONFIG.TILE_TOP_Y + 0.95, this.nextSpawnZ);
        }
      }
      this.lastLaneIndex = 1;
      this.nextSpawnZ -= stepDistance + 0.35;
      return;
    }

    const roll = Math.random();

    // Pattern A: 2-tile connected mini-bridge (safe breathing room + smooth rhythm)
    if (roll < 0.2 - difficulty * 0.08) {
      const lane = this._pickAdjacentLane(this.lastLaneIndex);
      const x = lanes[lane];
      this.tilePool.acquire(x, this.nextSpawnZ, 1, false);
      this.tilePool.acquire(x, this.nextSpawnZ - GAME_CONFIG.TILE_LENGTH - 0.12, 1, false);
      if (Math.random() < 0.55) {
        this.diamondManager.spawn(
          x,
          GAME_CONFIG.TILE_TOP_Y + 0.95,
          this.nextSpawnZ - GAME_CONFIG.TILE_LENGTH * 0.5
        );
      }
      this.lastLaneIndex = lane;
      this.nextSpawnZ -= GAME_CONFIG.TILE_LENGTH + 0.12 + stepDistance;
      return;
    }

    // Pattern B: Dual-choice fork (two lanes available; one holds a diamond reward!)
    if (roll < 0.42) {
      const laneA = this._pickAdjacentLane(this.lastLaneIndex);
      const laneB = laneA === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
      this.tilePool.acquire(lanes[laneA], this.nextSpawnZ, 1, false);
      this.tilePool.acquire(lanes[laneB], this.nextSpawnZ, 1, false);

      const diamondLane = Math.random() < 0.5 ? laneA : laneB;
      if (Math.random() < 0.75) {
        this.diamondManager.spawn(lanes[diamondLane], GAME_CONFIG.TILE_TOP_Y + 0.95, this.nextSpawnZ);
      }
      this.lastLaneIndex = Math.random() < 0.5 ? laneA : laneB;
      this.nextSpawnZ -= stepDistance;
      return;
    }

    // Pattern C: 2-wide platform step (left+center or center+right)
    if (roll < 0.56) {
      const shiftLeft = this.lastLaneIndex === 0 || (this.lastLaneIndex === 1 && Math.random() < 0.5);
      const centerX = shiftLeft ? (lanes[0] + lanes[1]) * 0.5 : (lanes[1] + lanes[2]) * 0.5;
      this.tilePool.acquire(centerX, this.nextSpawnZ, 2, false);
      if (Math.random() < 0.5) {
        this.diamondManager.spawn(centerX, GAME_CONFIG.TILE_TOP_Y + 0.95, this.nextSpawnZ);
      }
      this.lastLaneIndex = shiftLeft ? 0 : 2;
      this.nextSpawnZ -= stepDistance;
      return;
    }

    // Pattern D: Classic rhythmic single stepping stone (adjacent or same lane so every hop is fair)
    let nextLane;
    if (difficulty > 0.45 && Math.random() < 0.16 && this.lastLaneIndex !== 1) {
      // Occasional wide cross-lane leap reachable with long jump / mid-air steer
      nextLane = this.lastLaneIndex === 0 ? 2 : 0;
    } else {
      nextLane = this._pickAdjacentLane(this.lastLaneIndex);
    }

    const x = lanes[nextLane];
    this.tilePool.acquire(x, this.nextSpawnZ, 1, false);

    // Spawn diamond either hovering on the tile or mid-jump arc ahead!
    if (Math.random() < 0.42) {
      const midAir = Math.random() < 0.3;
      this.diamondManager.spawn(
        x,
        GAME_CONFIG.TILE_TOP_Y + (midAir ? 1.85 : 0.95),
        this.nextSpawnZ + (midAir ? stepDistance * 0.38 : 0)
      );
    }

    this.lastLaneIndex = nextLane;
    this.nextSpawnZ -= stepDistance;
  }

  _pickAdjacentLane(current) {
    if (current === 0) return Math.random() < 0.65 ? 1 : 0;
    if (current === 2) return Math.random() < 0.65 ? 1 : 2;
    const r = Math.random();
    if (r < 0.38) return 0;
    if (r < 0.76) return 2;
    return 1;
  }
}
