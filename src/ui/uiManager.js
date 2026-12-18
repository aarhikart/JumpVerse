/**
 * Manages all menu screens, gameplay HUD updates, floating callouts, and button bindings.
 */
export class UIManager {
  constructor({ audioManager, onPlay, onRestart, onMainMenu, onPauseToggle, onResume }) {
    this.audio = audioManager;
    this.callbacks = { onPlay, onRestart, onMainMenu, onPauseToggle, onResume };

    this.el = {
      screenStart: document.getElementById('screen-start'),
      screenPause: document.getElementById('screen-pause'),
      screenGameOver: document.getElementById('screen-gameover'),
      hudLeft: document.getElementById('hud-left'),
      hudDiamondsPill: document.getElementById('hud-diamonds-pill'),
      hudScore: document.getElementById('hud-score'),
      hudBest: document.getElementById('hud-best'),
      hudDiamonds: document.getElementById('hud-diamonds'),
      hudHint: document.getElementById('hud-hint'),
      mobileControls: document.getElementById('mobile-controls'),
      calloutContainer: document.getElementById('callout-container'),
      countdownOverlay: document.getElementById('countdown-overlay'),
      countdownText: document.getElementById('countdown-text'),
      countdownSub: document.getElementById('countdown-sub'),

      startBest: document.getElementById('start-best-score'),
      startTotalDiamonds: document.getElementById('start-total-diamonds'),

      gameOverScore: document.getElementById('gameover-score'),
      gameOverBest: document.getElementById('gameover-best'),
      gameOverDiamonds: document.getElementById('gameover-diamonds'),
      gameOverNewBest: document.getElementById('gameover-new-best'),

      btnPlay: document.getElementById('btn-play'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),
      btnRestart: document.getElementById('btn-restart'),
      btnMenu: document.getElementById('btn-menu'),
      btnSound: document.getElementById('btn-sound'),
      iconSoundOn: document.getElementById('icon-sound-on'),
      iconSoundOff: document.getElementById('icon-sound-off'),
    };

    this.hintTimer = null;
    this.lastHudScore = -1;
    this.lastHudBest = -1;
    this.lastHudDiamonds = -1;

    this._bindButtons();
    this.syncSoundIcon(this.audio.enabled);
  }

  _bindButtons() {
    this.el.btnPlay.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onPlay();
    });

    this.el.btnRestart.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onRestart();
    });

    this.el.btnMenu.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onMainMenu();
    });

    this.el.btnPause.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onPauseToggle();
    });

    this.el.btnResume.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onResume();
    });

    this.el.btnPauseRestart.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onRestart();
    });

    this.el.btnPauseMenu.addEventListener('click', () => {
      this.audio.playClick();
      this.callbacks.onMainMenu();
    });

    this.el.btnSound.addEventListener('click', () => {
      const next = !this.audio.enabled;
      this.audio.setEnabled(next);
      this.syncSoundIcon(next);
      if (next) this.audio.playClick();
    });
  }

  syncSoundIcon(enabled) {
    this.el.iconSoundOn.classList.toggle('hidden', !enabled);
    this.el.iconSoundOff.classList.toggle('hidden', enabled);
  }

  showStartScreen(bestScore, totalDiamonds) {
    this.el.startBest.textContent = String(bestScore);
    this.el.startTotalDiamonds.textContent = String(totalDiamonds);

    this.el.screenStart.classList.remove('hidden');
    this.el.screenStart.classList.add('flex');
    this.el.screenPause.classList.add('hidden');
    this.el.screenPause.classList.remove('flex');
    this.el.screenGameOver.classList.add('hidden');
    this.el.screenGameOver.classList.remove('flex');

    this._setHudVisible(false);
    this.hideCountdown();
    this.clearCallouts();
  }

  showCountdownStep(label, isGo = false) {
    this.el.screenStart.classList.add('hidden');
    this.el.screenStart.classList.remove('flex');
    this.el.screenPause.classList.add('hidden');
    this.el.screenPause.classList.remove('flex');
    this.el.screenGameOver.classList.add('hidden');
    this.el.screenGameOver.classList.remove('flex');

    this.el.countdownOverlay.classList.remove('hidden');
    this.el.countdownOverlay.classList.add('flex');
    this.el.countdownText.textContent = label;
    this.el.countdownSub.textContent = isGo ? 'Hop!' : 'Get Ready';

    // Restart pop animation cleanly on each step
    this.el.countdownText.classList.remove('countdown-pop');
    void this.el.countdownText.offsetWidth;
    this.el.countdownText.classList.add('countdown-pop');
  }

  hideCountdown() {
    this.el.countdownOverlay.classList.add('hidden');
    this.el.countdownOverlay.classList.remove('flex');
  }

  showGameplayHUD(score, bestScore, diamonds) {
    this.el.screenStart.classList.add('hidden');
    this.el.screenStart.classList.remove('flex');
    this.el.screenPause.classList.add('hidden');
    this.el.screenPause.classList.remove('flex');
    this.el.screenGameOver.classList.add('hidden');
    this.el.screenGameOver.classList.remove('flex');

    this._setHudVisible(true);
    this.lastHudScore = -1;
    this.lastHudBest = -1;
    this.lastHudDiamonds = -1;
    this.updateHUD(score, bestScore, diamonds);

    // Show brief helpful control hint at run start
    clearTimeout(this.hintTimer);
    this.el.hudHint.classList.remove('hidden', 'opacity-0');
    this.hintTimer = setTimeout(() => {
      this.el.hudHint.classList.add('opacity-0');
      setTimeout(() => this.el.hudHint.classList.add('hidden'), 500);
    }, 4500);
  }

  showPauseScreen(visible) {
    this.el.screenPause.classList.toggle('hidden', !visible);
    this.el.screenPause.classList.toggle('flex', visible);
  }

  showGameOverScreen({ score, bestScore, diamonds, isNewBest }) {
    this._setHudVisible(false);
    this.hideCountdown();
    this.clearCallouts();
    this.el.screenPause.classList.add('hidden');
    this.el.screenPause.classList.remove('flex');
    this.el.screenGameOver.classList.remove('hidden');
    this.el.screenGameOver.classList.add('flex');

    this.el.gameOverScore.textContent = String(score);
    this.el.gameOverBest.textContent = String(bestScore);
    this.el.gameOverDiamonds.textContent = String(diamonds);
    this.el.gameOverNewBest.classList.toggle('hidden', !isNewBest);
  }

  updateHUD(score, bestScore, diamonds) {
    if (score !== this.lastHudScore) {
      this.lastHudScore = score;
      this.el.hudScore.textContent = String(score);
    }
    if (bestScore !== this.lastHudBest) {
      this.lastHudBest = bestScore;
      this.el.hudBest.textContent = String(bestScore);
    }
    if (diamonds !== this.lastHudDiamonds) {
      this.lastHudDiamonds = diamonds;
      this.el.hudDiamonds.textContent = String(diamonds);
    }
  }

  showLandingCallout(isPerfect, combo) {
    this.clearCallouts();
    const wrap = document.createElement('div');
    wrap.className = 'callout-anim flex flex-col items-center';

    const label = document.createElement('span');
    if (isPerfect) {
      label.textContent = 'PERFECT';
      label.className =
        'text-2xl sm:text-3xl font-black tracking-wider bg-gradient-to-r from-cyan-200 via-sky-300 to-fuchsia-300 bg-clip-text text-transparent drop-shadow-[0_2px_12px_rgba(56,189,248,0.85)]';
    } else {
      label.textContent = 'GREAT';
      label.className =
        'text-xl sm:text-2xl font-extrabold tracking-wider text-cyan-200/95 drop-shadow-[0_2px_10px_rgba(56,189,248,0.65)]';
    }
    wrap.appendChild(label);

    if (isPerfect && combo > 1) {
      const sub = document.createElement('span');
      sub.textContent = `x${combo}`;
      sub.className =
        'text-sm sm:text-base font-black text-amber-300 drop-shadow-[0_2px_8px_rgba(251,191,36,0.8)] -mt-1';
      wrap.appendChild(sub);
    }

    this.el.calloutContainer.appendChild(wrap);
    setTimeout(() => {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }, 860);
  }

  clearCallouts() {
    this.el.calloutContainer.innerHTML = '';
  }

  _setHudVisible(visible) {
    this.el.hudLeft.classList.toggle('hidden', !visible);
    this.el.hudLeft.classList.toggle('flex', visible);
    this.el.hudDiamondsPill.classList.toggle('hidden', !visible);
    this.el.hudDiamondsPill.classList.toggle('flex', visible);
    this.el.btnPause.classList.toggle('hidden', !visible);
    this.el.btnPause.classList.toggle('flex', visible);
    if (this.el.mobileControls) {
      this.el.mobileControls.classList.toggle('hidden', !visible);
    }
    if (!visible) {
      clearTimeout(this.hintTimer);
      this.el.hudHint.classList.add('hidden');
    }
  }
}
