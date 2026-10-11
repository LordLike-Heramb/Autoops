/**
 * AutoOps Sound Alerts
 * Uses Web Audio API — no external sound files needed.
 * All sounds are synthesized in the browser.
 */

let ctx = null;
let enabled = true;

function getCtx() {
  if (!ctx && typeof window !== "undefined") {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      ctx = new AudioCtx();
    }
  }
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

// Automatically resume suspended AudioContext on first user interaction
if (typeof window !== "undefined") {
  const unlockAudio = () => {
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("click", unlockAudio, { once: true, passive: true });
  window.addEventListener("keydown", unlockAudio, { once: true, passive: true });
  window.addEventListener("touchstart", unlockAudio, { once: true, passive: true });
}

function playTone(frequency, duration, type = "sine", volume = 0.15, delay = 0) {
  if (!enabled) return;
  try {
    const ac  = getCtx();
    if (!ac) return;
    if (ac.state === "suspended") {
      ac.resume().catch(() => {});
    }
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ac.currentTime + delay);
    gain.gain.setValueAtTime(0, ac.currentTime + delay);
    gain.gain.linearRampToValueAtTime(volume, ac.currentTime + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + duration);
    osc.start(ac.currentTime + delay);
    osc.stop(ac.currentTime + delay + duration + 0.05);
  } catch (_) {}
}

/** Alert beep — played when a container crashes */
export function playCrashSound() {
  // Descending two-tone warning
  playTone(880, 0.18, "square", 0.12, 0);
  playTone(440, 0.35, "square", 0.10, 0.2);
}

/** Success chime — played when a container is healed */
export function playHealedSound() {
  // Ascending three-note chime
  playTone(523, 0.15, "sine", 0.12, 0);     // C5
  playTone(659, 0.15, "sine", 0.12, 0.16);  // E5
  playTone(784, 0.30, "sine", 0.12, 0.32);  // G5
}

/** Soft click — played when pipeline node transitions */
export function playStepSound() {
  playTone(1200, 0.06, "sine", 0.06, 0);
}

export function setSoundEnabled(val) { enabled = val; }
export function isSoundEnabled()     { return enabled; }
