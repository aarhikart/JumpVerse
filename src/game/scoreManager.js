import { GAME_CONFIG } from '../config/gameConfig.js';
import { storageManager } from '../storage/storageManager.js';

/**
 * Tracks current run score, combo multiplier, diamonds collected, and best score.
 */
export class ScoreManager {
  constructor() {
    this.score = 0;
    this.diamonds = 0;
    this.combo = 0;
    this.bestScore = storageManager.getHighScore();
    this.totalDiamondsSaved = storageManager.getTotalDiamonds();
    this.lastDisplayedScore = -1;
    this.lastDisplayedDiamonds = -1;
  }

  resetRun() {
    this.score = 0;
    this.diamonds = 0;
    this.combo = 0;
    this.bestScore = storageManager.getHighScore();
    this.totalDiamondsSaved = storageManager.getTotalDiamonds();
    this.lastDisplayedScore = -1;
    this.lastDisplayedDiamonds = -1;
  }

  addTileLanding(isPerfect) {
    if (isPerfect) {
      this.combo += 1;
      const bonus = Math.min(8, this.combo);
      this.score += 2 + bonus;
    } else {
      this.combo = 0;
      this.score += 1;
    }
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
    return this.combo;
  }

  addDiamond() {
    this.diamonds += 1;
    this.score += GAME_CONFIG.DIAMOND_SCORE_VALUE;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
  }

  finalizeRun() {
    const isNewBest = storageManager.recordRunEnd(this.score, this.diamonds);
    this.bestScore = storageManager.getHighScore();
    this.totalDiamondsSaved = storageManager.getTotalDiamonds();
    return isNewBest;
  }
}
