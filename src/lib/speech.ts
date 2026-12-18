import { plain } from "./text";

/**
 * Speaks Japanese with the browser's Web Speech API (no server, no cost).
 * Kept behind this one function so a cloud TTS can replace it later.
 * Returns false when the browser has no speech support.
 */
export function speak(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = "ja-JP";
  u.rate = 0.9;
  const voice = synth.getVoices().find((v) => /^ja/i.test(v.lang));
  if (voice) u.voice = voice;
  synth.speak(u);
  return true;
}

/** Voices load asynchronously in some browsers; call once early so the first speak() finds a Japanese voice. */
export function warmUpVoices() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.getVoices();
}
