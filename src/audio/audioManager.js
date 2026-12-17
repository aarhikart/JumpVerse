import { storageManager } from '../storage/storageManager.js';

/**
 * Procedural Web Audio synthesizer for sound effects and adaptive fantasy background music.
 * Zero external audio assets needed, keeping bundle size minimal and autoplay-safe.
 */
class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.enabled = storageManager.isSoundEnabled();
    this.isMusicPlaying = false;
    this.isHidden = false;
    this.musicTimer = null;
    this.stepIndex = 0;

    // Dreamy pentatonic/synthwave arpeggio frequencies (Hz)
    this.chords = [
      [146.83, 220.0, 261.63, 329.63, 440.0, 523.25], // Dm9
      [174.61, 261.63, 329.63, 392.0, 523.25, 659.25], // Fmaj9
      [130.81, 196.0, 246.94, 293.66, 392.0, 493.88], // Cmaj9
      [116.54, 174.61, 220.0, 293.66, 349.23, 440.0], // Bbmaj7
    ];
    this.arpPattern = [1, 2, 3, 5, 3, 4, 2, 5];
    this.pentatonicScale = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
  }

  _ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled && !this.isHidden ? 0.72 : 0.0;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.75;
      this.sfxGain.connect(this.masterGain);
      return true;
    } catch {
      return false;
    }
  }

  unlock() {
    if (!this._ensureContext()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.enabled && !this.isMusicPlaying) {
      this.startMusic();
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    storageManager.setSoundEnabled(this.enabled);
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        this.enabled && !this.isHidden ? 0.72 : 0.0,
        now,
        0.04
      );
    }
    if (this.enabled) {
      this.unlock();
      if (!this.isMusicPlaying) this.startMusic();
    }
    return this.enabled;
  }

  setVisibilityHidden(hidden) {
    this.isHidden = Boolean(hidden);
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      this.enabled && !this.isHidden ? 0.72 : 0.0,
      now,
      0.04
    );
    if (this.isHidden && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!this.isHidden && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  startMusic() {
    if (this.isMusicPlaying || !this._ensureContext()) return;
    this.isMusicPlaying = true;
    this._scheduleNextBeat();
  }

  stopMusic() {
    this.isMusicPlaying = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  _scheduleNextBeat() {
    if (!this.isMusicPlaying) return;
    if (this.ctx && this.ctx.state === 'running' && this.enabled && !this.isHidden) {
      const now = this.ctx.currentTime;
      const chordIdx = Math.floor(this.stepIndex / 8) % this.chords.length;
      const chord = this.chords[chordIdx];
      const beatInBar = this.stepIndex % 8;

      // Warm bass/pad on beat 0 of every bar
      if (beatInBar === 0) {
        this._playMusicTone(chord[0], now, 1.45, 'triangle', 0.24, 520);
        this._playMusicTone(chord[1], now, 1.45, 'sine', 0.14, 700);
      }

      // Soft melodic arpeggio pluck
      const noteFreq = chord[this.arpPattern[beatInBar]];
      this._playMusicTone(noteFreq, now, 0.28, 'sine', 0.13, 1800);

      // Gentle rhythmic pulse on off-beats
      if (beatInBar % 2 === 0) {
        this._playMusicTone(chord[0] * 0.5, now, 0.18, 'sine', 0.15, 260);
      }
      this.stepIndex += 1;
    }
    this.musicTimer = setTimeout(() => this._scheduleNextBeat(), 210);
  }

  _playMusicTone(freq, startTime, duration, type, volume, cutoff) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  playClick() {
    if (!this.enabled || !this._ensureContext()) return;
    this.unlock();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playCountdownTick(isGo = false) {
    if (!this.enabled || !this._ensureContext()) return;
    this.unlock();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 523.25, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.14);
    }
    gain.gain.setValueAtTime(isGo ? 0.24 : 0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.28 : 0.15));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.3 : 0.16));
  }

  playJump() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playLand(isPerfect = false, combo = 0) {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;

    // Soft bass thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(160, now);
    thud.frequency.exponentialRampToValueAtTime(65, now + 0.09);
    thudGain.gain.setValueAtTime(0.22, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.11);

    // Musical bell chime rising with combo on PERFECT landings
    if (isPerfect) {
      const note = this.pentatonicScale[combo % this.pentatonicScale.length];
      const chime = this.ctx.createOscillator();
      const chimeGain = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(note, now);
      chimeGain.gain.setValueAtTime(0.18, now);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      chime.connect(chimeGain);
      chimeGain.connect(this.sfxGain);
      chime.start(now);
      chime.stop(now + 0.25);
    }
  }

  playDiamond() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1318.51];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  playGameOver() {
    if (!this.enabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const freqs = [392.0, 329.63, 246.94, 174.61];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.25);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}

export const audioManager = new AudioManager();
