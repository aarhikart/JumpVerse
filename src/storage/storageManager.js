/**
 * Safe LocalStorage wrapper with in-memory fallback when storage is unavailable or restricted.
 */
const STORAGE_KEY = 'starlight_hop_save_v1';

const DEFAULT_DATA = {
  highScore: 0,
  totalDiamonds: 0,
  gamesPlayed: 0,
  soundEnabled: true,
  highQuality: true,
};

class StorageManager {
  constructor() {
    this.memoryFallback = { ...DEFAULT_DATA };
    this.storageAvailable = this._checkAvailability();
    this.data = this._load();
  }

  _checkAvailability() {
    try {
      const testKey = '__starlight_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  _load() {
    if (!this.storageAvailable) {
      return { ...this.memoryFallback };
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_DATA };
      const parsed = JSON.parse(raw);
      return {
        highScore: Number.isFinite(parsed.highScore) ? Math.max(0, Math.floor(parsed.highScore)) : 0,
        totalDiamonds: Number.isFinite(parsed.totalDiamonds)
          ? Math.max(0, Math.floor(parsed.totalDiamonds))
          : 0,
        gamesPlayed: Number.isFinite(parsed.gamesPlayed)
          ? Math.max(0, Math.floor(parsed.gamesPlayed))
          : 0,
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
        highQuality: typeof parsed.highQuality === 'boolean' ? parsed.highQuality : true,
      };
    } catch {
      return { ...DEFAULT_DATA };
    }
  }

  _save() {
    this.memoryFallback = { ...this.data };
    if (!this.storageAvailable) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota or iframe restriction errors gracefully
    }
  }

  getHighScore() {
    return this.data.highScore;
  }

  getTotalDiamonds() {
    return this.data.totalDiamonds;
  }

  getGamesPlayed() {
    return this.data.gamesPlayed;
  }

  isSoundEnabled() {
    return this.data.soundEnabled;
  }

  setSoundEnabled(enabled) {
    this.data.soundEnabled = Boolean(enabled);
    this._save();
  }

  recordRunEnd(score, diamondsEarned) {
    const cleanScore = Math.max(0, Math.floor(score));
    const cleanDiamonds = Math.max(0, Math.floor(diamondsEarned));
    const isNewBest = cleanScore > this.data.highScore;
    if (isNewBest) {
      this.data.highScore = cleanScore;
    }
    this.data.totalDiamonds += cleanDiamonds;
    this.data.gamesPlayed += 1;
    this._save();
    return isNewBest;
  }
}

export const storageManager = new StorageManager();
