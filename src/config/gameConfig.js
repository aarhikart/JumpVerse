/**
 * Central configuration constants for physics, world generation, visuals, and pooling.
 */
export const GAME_CONFIG = {
  // Player lateral bounds and lane coordinates
  LANE_POSITIONS: [-2.35, 0, 2.35],
  MAX_X: 4.5,
  MOVE_ON_TILE_SPEED: 4.8,
  MOVE_ON_TILE_ACCEL: 24.0,
  LATERAL_JUMP_SPEED: 3.55,
  AIR_STEER_ACCEL: 16.0,

  // Tile-to-tile jump speeds & realistic gravity
  BASE_JUMP_FORWARD_SPEED: 5.4,
  SHORT_JUMP_FORWARD_SPEED: 3.7,
  LONG_JUMP_FORWARD_BOOST: 0.75,
  GRAVITY: -34.0,
  JUMP_HOLD_GRAVITY_SCALE: 0.62,
  MAX_JUMP_HOLD_TIME: 0.22,
  JUMP_VELOCITY: 11.8,
  JUMP_BUFFER_TIME: 0.08,
  FALL_GAME_OVER_Y: -2.25,
  FLOOR_Y: -2.85,

  // Tile dimensions & pooling
  TILE_TOP_Y: 0.0,
  TILE_HEIGHT: 0.34,
  TILE_WIDTH: 2.1,
  TILE_LENGTH: 2.25,
  TILE_RIM_HALF_EXTENT: 0.06,
  TILE_CORNER_RADIUS: 0.28,
  PLAYER_FOOT_RADIUS: 0.32,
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
