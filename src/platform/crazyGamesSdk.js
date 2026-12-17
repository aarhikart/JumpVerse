/**
 * Isolated CrazyGames HTML5 SDK v3 integration with graceful local/offline fallback.
 */
class CrazyGamesPlatform {
  constructor() {
    this.initialized = false;
    this.isGameplayActive = false;
  }

  _getSdk() {
    return typeof window !== 'undefined' && window.CrazyGames && window.CrazyGames.SDK
      ? window.CrazyGames.SDK
      : null;
  }

  async init() {
    const sdk = this._getSdk();
    if (!sdk) return false;
    try {
      await sdk.init();
      this.initialized = true;
      return true;
    } catch {
      this.initialized = false;
      return false;
    }
  }

  loadingStart() {
    const sdk = this._getSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.loadingStart();
    } catch {
      // Graceful no-op outside CrazyGames
    }
  }

  loadingStop() {
    const sdk = this._getSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.loadingStop();
    } catch {
      // Graceful no-op outside CrazyGames
    }
  }

  gameplayStart() {
    if (this.isGameplayActive) return;
    this.isGameplayActive = true;
    const sdk = this._getSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.gameplayStart();
    } catch {
      // Graceful no-op
    }
  }

  gameplayStop() {
    if (!this.isGameplayActive) return;
    this.isGameplayActive = false;
    const sdk = this._getSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.gameplayStop();
    } catch {
      // Graceful no-op
    }
  }

  happytime() {
    const sdk = this._getSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.happytime();
    } catch {
      // Graceful no-op
    }
  }
}

export const crazyGamesSdk = new CrazyGamesPlatform();
