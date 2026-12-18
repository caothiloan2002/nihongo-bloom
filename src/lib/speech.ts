import { plain } from "./text";

export type SpeakEvents = {
  /** The voice actually started (audio is playing). */
  onStart?: () => void;
  /** Finished, interrupted by another speak(), or failed. Called exactly once. */
  onEnd?: () => void;
};

/**
 * Speaks Japanese with the browser's Web Speech API (no server, no cost).
 * Kept behind this one function so a cloud TTS can replace it later.
 * Returns false when the browser has no speech support.
 *
 * Browsers often take a moment before the first sound (loading the voice), so callers
 * should show a "loading" state until onStart, then a "speaking" state until onEnd.
 */
export function speak(text: string, events: SpeakEvents = {}): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;

  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(watchdog);
    events.onEnd?.();
  };

  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = "ja-JP";
  u.rate = 0.9;
  const voice = synth.getVoices().find((v) => /^ja/i.test(v.lang));
  if (voice) u.voice = voice;
  u.onstart = () => {
    clearTimeout(watchdog);
    events.onStart?.();
  };
  u.onend = end;
  u.onerror = end; // also fires with "interrupted" when another word is spoken

  // Some browsers never fire onstart when no voice is available; do not spin forever.
  const watchdog = setTimeout(end, 10_000);

  synth.cancel();
  synth.resume(); // Chrome can get stuck "paused" after a tab was in the background
  synth.speak(u);
  return true;
}

/** Voices load asynchronously in some browsers; call once early so the first speak() finds a Japanese voice. */
export function warmUpVoices() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.getVoices();
}
