/**
 * Small feedback cues for Trail Dash, ported from NextHop (MIT). Sound and
 * vibration are niceties, so every failure here is ignored.
 */

let toneContext: AudioContext | undefined;

/** One short synthesized blip, optionally sliding in pitch. */
export const playTone = (
  frequency: number,
  seconds: number,
  options: { type?: OscillatorType; volume?: number; slideTo?: number } = {}
) => {
  if (typeof window === "undefined" || !("AudioContext" in window)) return;
  try {
    toneContext ??= new AudioContext();
    const context = toneContext;
    void context.resume().catch(() => {});
    const at = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = options.type ?? "square";
    oscillator.frequency.setValueAtTime(frequency, at);
    if (options.slideTo)
      oscillator.frequency.exponentialRampToValueAtTime(
        options.slideTo,
        at + seconds
      );
    gain.gain.setValueAtTime(options.volume ?? 0.05, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + seconds);
  } catch {
    // A blocked or missing AudioContext is not an error.
  }
};

/** The app's own answer sounds, so Trail Dash sounds like normal Practice. */
export const playAnswerSound = (correct: boolean) => {
  if (typeof window === "undefined") return;
  try {
    const audio = new Audio(correct ? "/correct.wav" : "/incorrect.wav");
    audio.volume = correct ? 0.45 : 0.35;
    void audio.play().catch(() => {});
  } catch {
    // Browsers can block audio before the learner has interacted.
  }
};

export type HapticCue = "correct" | "incorrect";

const VIBRATION: Record<HapticCue, number | number[]> = {
  correct: 12,
  incorrect: [18, 60, 18],
};

/** A short physical cue where the device supports vibration. */
export const playHaptic = (cue: HapticCue) => {
  if (typeof window === "undefined") return;
  try {
    navigator.vibrate?.(VIBRATION[cue]);
  } catch {
    // Some browsers throw when vibration is blocked by permissions policy.
  }
};
