import { GAME_CONFIG } from '../config/gameConfig.js';
import { SceneManager } from '../scene/sceneManager.js';
import { TilePool } from '../world/tilePool.js';
import { ParticleSystem } from '../world/particleSystem.js';
import { DiamondManager } from '../world/diamondManager.js';
import { WorldGenerator } from '../world/worldGenerator.js';
import { PlayerController } from '../player/playerController.js';
import { CollisionSystem } from '../world/collisionSystem.js';
import { ScoreManager } from './scoreManager.js';
import { UIManager } from '../ui/uiManager.js';
import { audioManager } from '../audio/audioManager.js';
import { storageManager } from '../storage/storageManager.js';
import { crazyGamesSdk } from '../platform/crazyGamesSdk.js';

const STATE = {
  MENU: 'MENU',
  COUNTDOWN: 'COUNTDOWN',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
};

/**
 * Coordinates the Three.js render loop, gameplay state machine, CrazyGames lifecycle events,
 * resize/visibility handlers, and subsystems.
 */
export class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = STATE.MENU;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsedTime = 0;
    this.gameOverDelayTimer = null;
    this.countdownRemaining = 0;
    this.countdownStepShown = -1;
    this.goBannerTimer = null;

    this.sceneManager = new SceneManager(canvas);
    this.particleSystem = new ParticleSystem(this.sceneManager.scene);
    this.tilePool = new TilePool(this.sceneManager.scene);
    this.diamondManager = new DiamondManager(
      this.sceneManager.scene,
      this.particleSystem,
      audioManager
    );
    this.worldGenerator = new WorldGenerator(this.tilePool, this.diamondManager);
    this.player = new PlayerController(this.sceneManager.scene, canvas, audioManager);
    this.collisionSystem = new CollisionSystem(this.tilePool, this.particleSystem);
    this.scoreManager = new ScoreManager();

    this.ui = new UIManager({
      audioManager,
      onPlay: () => this.startNewRun(),
      onRestart: () => this.startNewRun(),
      onMainMenu: () => this.goToMainMenu(),
      onPauseToggle: () => this.togglePause(),
      onResume: () => this.resumeGame(),
    });

    this._bindLifecycleEvents();
    this._setupMenuPreview();
    this.startLoop();
  }

  _bindLifecycleEvents() {
    this._onResize = () => this.sceneManager.handleResize();
    window.addEventListener('resize', this._onResize);

    this._onVisibilityChange = () => {
      const hidden = document.hidden;
      audioManager.setVisibilityHidden(hidden);
      if (hidden && this.state === STATE.PLAYING) {
        this.pauseGame();
      } else if (hidden && this.state === STATE.COUNTDOWN) {
        this._setupMenuPreview();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    this._onKeyPause = (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === STATE.PLAYING) {
          this.pauseGame();
        } else if (this.state === STATE.PAUSED) {
          this.resumeGame();
        }
      }
    };
    window.addEventListener('keydown', this._onKeyPause);
  }

  _setupMenuPreview() {
    clearTimeout(this.gameOverDelayTimer);
    clearTimeout(this.goBannerTimer);
    this.state = STATE.MENU;
    this.player.setInputEnabled(false);
    this.player.reset();
    this.particleSystem.clear();
    this.worldGenerator.reset();
    this.sceneManager.snapCameraToPlayer(this.player.position);
    this.ui.showStartScreen(
      storageManager.getHighScore(),
      storageManager.getTotalDiamonds()
    );
  }

  goToMainMenu() {
    crazyGamesSdk.gameplayStop();
    this._setupMenuPreview();
  }

  startNewRun() {
    if (this.state === STATE.COUNTDOWN) return;
    clearTimeout(this.gameOverDelayTimer);
    clearTimeout(this.goBannerTimer);
    audioManager.unlock();
    this.scoreManager.resetRun();
    this.player.setInputEnabled(false);
    this.player.reset();
    this.particleSystem.clear();
    this.worldGenerator.reset();
    this.sceneManager.snapCameraToPlayer(this.player.position);

    this.ui.showGameplayHUD(
      this.scoreManager.score,
      this.scoreManager.bestScore,
      this.scoreManager.diamonds
    );

    // Begin 3 -> 2 -> 1 countdown before launching directly into gameplay
    this.state = STATE.COUNTDOWN;
    this.countdownRemaining = 2.04; // 3 steps x 0.68s
    this.countdownStepShown = 3;
    this.ui.showCountdownStep('3', false);
    audioManager.playCountdownTick(false);
  }

  _beginGameplayAfterCountdown() {
    this.state = STATE.PLAYING;
    this.player.clearPendingInputs();
    this.player.setInputEnabled(true);
    this.ui.showCountdownStep('GO!', true);
    audioManager.playCountdownTick(true);
    crazyGamesSdk.gameplayStart();

    clearTimeout(this.goBannerTimer);
    this.goBannerTimer = setTimeout(() => {
      this.ui.hideCountdown();
    }, 420);
  }

  pauseGame() {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED;
    this.player.setInputEnabled(false);
    this.ui.showPauseScreen(true);
    crazyGamesSdk.gameplayStop();
  }

  resumeGame() {
    if (this.state !== STATE.PAUSED) return;
    audioManager.unlock();
    this.lastTime = performance.now();
    this.state = STATE.PLAYING;
    this.player.setInputEnabled(true);
    this.ui.showPauseScreen(false);
    crazyGamesSdk.gameplayStart();
  }

  togglePause() {
    if (this.state === STATE.PLAYING) {
      this.pauseGame();
    } else if (this.state === STATE.PAUSED) {
      this.resumeGame();
    }
  }

  _triggerGameOver() {
    if (this.player.isDead) return;
    this.player.isDead = true;
    this.player.setInputEnabled(false);
    this.ui.clearCallouts();
    this.ui.hideCountdown();
    this.particleSystem.emitLandingBurst(
      this.player.position.x,
      this.player.position.y,
      this.player.position.z,
      0xa855f7,
      14
    );
    audioManager.playGameOver();
    crazyGamesSdk.gameplayStop();

    const previousBest = storageManager.getHighScore();
    const isNewBest = this.scoreManager.finalizeRun();
    if (isNewBest && previousBest > 0 && this.scoreManager.score >= 15) {
      crazyGamesSdk.happytime();
    }

    // Brief dramatic poof above the reflective floor before showing Game Over card
    this.gameOverDelayTimer = setTimeout(() => {
      if (this.state !== STATE.PLAYING) return;
      this.state = STATE.GAME_OVER;
      this.ui.showGameOverScreen({
        score: this.scoreManager.score,
        bestScore: this.scoreManager.bestScore,
        diamonds: this.scoreManager.diamonds,
        isNewBest,
      });
    }, 380);
  }

  startLoop() {
    this.lastTime = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      // Clamp dt to prevent giant physics jumps on frame spikes or tab switch
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this._update(dt);
      this.sceneManager.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt) {
    if (this.state === STATE.PAUSED) {
      return;
    }

    this.elapsedTime += dt;

    if (this.state === STATE.MENU) {
      this.player.updateMenuIdle(this.elapsedTime);
      this.diamondManager.update(dt, this.elapsedTime, this.player.position, null);
      this.sceneManager.updateEnvironment(this.player.position, this.elapsedTime, dt, true);
      return;
    }

    if (this.state === STATE.COUNTDOWN) {
      this.countdownRemaining -= dt;
      this.player.updateCountdownReady(this.elapsedTime);
      this.diamondManager.update(dt, this.elapsedTime, this.player.position, null);
      this.sceneManager.updateEnvironment(this.player.position, this.elapsedTime, dt, false);

      if (this.countdownRemaining <= 0) {
        this._beginGameplayAfterCountdown();
      } else {
        const step = Math.ceil(this.countdownRemaining / 0.68);
        if (step !== this.countdownStepShown && step >= 1 && step <= 3) {
          this.countdownStepShown = step;
          this.ui.showCountdownStep(String(step), false);
          audioManager.playCountdownTick(false);
        }
      }
      return;
    }

    if (this.state === STATE.GAME_OVER) {
      this.particleSystem.update(dt);
      this.tilePool.update(dt);
      this.diamondManager.update(dt, this.elapsedTime, this.player.position, null);
      this.sceneManager.updateEnvironment(this.player.position, this.elapsedTime, dt, false);
      return;
    }

    // STATE.PLAYING
    const prevY = this.player.position.y;
    this.player.update(dt, this.scoreManager.score);

    if (!this.player.isDead) {
      const collision = this.collisionSystem.resolveTileSupport(this.player, prevY);
      if (collision.landedTile) {
        const combo = collision.firstHit
          ? this.scoreManager.addTileLanding(collision.isPerfect)
          : this.scoreManager.combo;
        this.player.onLand(collision.isPerfect, combo);
        if (collision.firstHit) {
          this.ui.showLandingCallout(collision.isPerfect, combo);
        }
      }

      // Check diamond pickups
      this.diamondManager.update(dt, this.elapsedTime, this.player.position, () => {
        this.scoreManager.addDiamond();
      });

      // Stream endless world tiles ahead & recycle old tiles behind
      this.worldGenerator.generateAhead(this.player.position.z, this.scoreManager.score);

      // Update HUD only when values changed
      this.ui.updateHUD(
        this.scoreManager.score,
        this.scoreManager.bestScore,
        this.scoreManager.diamonds
      );

      // Check fall into abyss
      if (this.player.position.y < GAME_CONFIG.FALL_GAME_OVER_Y) {
        this._triggerGameOver();
      }
    } else {
      this.diamondManager.update(dt, this.elapsedTime, this.player.position, null);
    }

    this.tilePool.update(dt);
    this.particleSystem.update(dt);
    this.sceneManager.updateEnvironment(this.player.position, this.elapsedTime, dt, false);
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.gameOverDelayTimer);
    clearTimeout(this.goBannerTimer);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.removeEventListener('keydown', this._onKeyPause);
    this.player.dispose();
    this.tilePool.dispose();
    this.diamondManager.dispose();
    this.particleSystem.dispose();
    this.sceneManager.dispose();
  }
}
