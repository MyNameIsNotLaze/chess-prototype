// Procedural Web Audio API chess sound effects

class SoundEffects {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'triangle', gainPeak = 0.14, delay = 0, freqEnd = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove() {
    this._tone(190, 0.075, 'triangle', 0.16, 0, 95);
  }

  playCapture() {
    this._tone(280, 0.055, 'sawtooth', 0.12, 0, 110);
    this._tone(160, 0.08, 'triangle', 0.15, 0.015, 75);
  }

  playCastle() {
    this._tone(180, 0.065, 'triangle', 0.14, 0, 95);
    this._tone(210, 0.065, 'triangle', 0.14, 0.085, 105);
  }

  playCheck() {
    this._tone(520, 0.14, 'sine', 0.16, 0, 390);
    this._tone(210, 0.08, 'triangle', 0.12, 0, 110);
  }

  playPromote() {
    this._tone(440, 0.09, 'sine', 0.12, 0);
    this._tone(660, 0.14, 'sine', 0.14, 0.07);
  }

  playGameEnd() {
    this._tone(330, 0.18, 'sine', 0.12, 0);
    this._tone(440, 0.18, 'sine', 0.12, 0.1);
    this._tone(554, 0.28, 'sine', 0.14, 0.2);
  }

  playError() {
    this._tone(150, 0.12, 'sawtooth', 0.08, 0, 110);
  }
}

export const soundFX = new SoundEffects();
