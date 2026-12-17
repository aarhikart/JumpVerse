/**
 * Central configuration constants for physics, world generation, visuals, and pooling.
 */
export const GAME_CONFIG = {
  // Player lateral bounds and lane coordinates
  LANE_POSITIONS: [-2.35, 0, 2.35],
  MAX_X: 3.15,
  LATERAL_SPEED: 9.8,
  SWIPE_STEP: 2.35,

  // Forward speed & progressive difficulty (gentle start, gradual increments)
  BASE_FORWARD_SPEED: 5.8,
  MAX_FORWARD_SPEED: 14.5,
  SPEED_INCREMENT_PER_SCORE: 0.0065,

  // Jump & gravity physics
  GRAVITY: -36.0,
  JUMP_VELOCITY: 13.4,
  COYOTE_TIME: 0.14,
  JUMP_BUFFER_TIME: 0.15,
  FALL_GAME_OVER_Y: -2.25,
  FLOOR_Y: -2.85,

  // Tile dimensions & pooling
  TILE_TOP_Y: 0.0,
  TILE_HEIGHT: 0.34,
  TILE_WIDTH: 2.1,
  TILE_LENGTH: 2.25,
  TILE_EDGE_FORGIVENESS: 0.2,
  TILE_PERFECT_RADIUS: 0.58,
  TILE_POOL_SIZE: 54,
  SPAWN_AHEAD_DISTANCE: 68,
  DESPAWN_BEHIND_DISTANCE: 12,

  // Collectibles & particles
  DIAMOND_POOL_SIZE: 28,
  DIAMOND_COLLECT_RADIUS: 1.05,
  DIAMOND_SCORE_VALUE: 10,
  PARTICLE_POOL_SIZE: 90,

  // Environment decorations
  DECOR_ROWS_POOL: 26,
  DECOR_STEP_Z: 5.5,
  FIREFLY_COUNT: 75,

  // Visual palette (Primary Dark Blue & Purple Fantasy Theme)
  COLORS: {
    skyTop: 0x070a1f,
    skyMid: 0x161748,
    skyHorizon: 0x3b1d6a,
    fogColor: 0x181542,
    floorColor: 0x0b1030,
    tileFill: 0x12327a,
    tileEmissive: 0x0c347a,
    tileRim: 0x67e8f9,
    tileActiveFill: 0x1e60b8,
    tileActiveRim: 0xe0f2fe,
    tileWideFill: 0x3b1f7a,
    tileWideRim: 0xc084fc,
    diamondColor: 0xfacc15,
    diamondEmissive: 0xf59e0b,
    moonColor: 0xbfdbfe,
  },
};
