class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, volume = 0.08, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPhaseChime() {
    this.playTone(440, 0.25, 'triangle', 0.06, 0);
    this.playTone(554.37, 0.35, 'triangle', 0.06, 0.12);
  }

  playCardFlip() {
    this.playTone(330, 0.14, 'sine', 0.07, 0);
    this.playTone(493.88, 0.2, 'triangle', 0.06, 0.06);
  }

  playSuccess() {
    this.playTone(392.0, 0.25, 'triangle', 0.08, 0);
    this.playTone(493.88, 0.25, 'triangle', 0.08, 0.12);
    this.playTone(587.33, 0.45, 'triangle', 0.09, 0.24);
  }

  playFail() {
    this.playTone(220.0, 0.35, 'sawtooth', 0.05, 0);
    this.playTone(155.56, 0.55, 'sawtooth', 0.05, 0.18);
  }
}

export const soundEngine = new SoundEngine();
