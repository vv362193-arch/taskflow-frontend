let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem("taskflow_sound_enabled") !== "false";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean) {
  localStorage.setItem("taskflow_sound_enabled", enabled ? "true" : "false");
}

export function getSoundEnabled(): boolean {
  return isSoundEnabled();
}

// ── Sound type ─────────────────────────────────────────────────────────────
export type SoundType = "bell" | "chime" | "pop" | "soft";

export function getSoundType(): SoundType {
  try {
    return (localStorage.getItem("taskflow_sound_type") as SoundType) || "bell";
  } catch { return "bell"; }
}

export function setSoundType(type: SoundType) {
  localStorage.setItem("taskflow_sound_type", type);
}

// ── Sound implementations ──────────────────────────────────────────────────

/** Bell — dual-oscillator bell-like ding (default) */
export function playBellSound() {
  try {
    const ac = getCtx();
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    const duration = 0.12;
    // Fundamental
    const gain1 = ac.createGain();
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + duration);
    gain1.connect(ac.destination);
    const osc1 = ac.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 830;
    osc1.connect(gain1);
    osc1.start(now);
    osc1.stop(now + duration);
    // Harmonic
    const gain2 = ac.createGain();
    gain2.gain.setValueAtTime(0.07, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + duration);
    gain2.connect(ac.destination);
    const osc2 = ac.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = 1245;
    osc2.connect(gain2);
    osc2.start(now);
    osc2.stop(now + duration);
  } catch { /* silent fail */ }
}

/** Chime — 3-note ascending C5-E5-G5 */
export function playChimeSound() {
  try {
    const ac = getCtx();
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.15, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.1);
      gain.connect(ac.destination);
      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.1);
    });
  } catch { /* silent fail */ }
}

/** Pop — short percussive 440Hz */
export function playPopSound() {
  try {
    const ac = getCtx();
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    gain.connect(ac.destination);
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 440;
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch { /* silent fail */ }
}

/** Soft — low gentle 330Hz sine, slow fade */
export function playSoftSound() {
  try {
    const ac = getCtx();
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    gain.connect(ac.destination);
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 330;
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch { /* silent fail */ }
}

/** Play the user's selected notification sound */
export function playNotificationDing() {
  if (!isSoundEnabled()) return;
  const type = getSoundType();
  switch (type) {
    case "chime": playChimeSound(); break;
    case "pop": playPopSound(); break;
    case "soft": playSoftSound(); break;
    default: playBellSound(); break;
  }
}

/** Backward-compat alias used by existing call sites */
export function playStatusSound(_newStatus: string) {
  // Sound is now triggered via the push notification system, not per-status
}
