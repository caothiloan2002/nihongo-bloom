import { plain } from "./text";

/** Pure helpers of the listening screens: video links, pasted transcripts, sentence timing. */

const VIDEO_ID = /^[\w-]{11}$/;

/** The video id from any usual YouTube link (or the bare id), or null. */
export function parseVideoId(input: string): string | null {
  const s = input.trim();
  if (VIDEO_ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const id =
    host === "youtu.be"
      ? parts[0]
      : host === "youtube.com" || host === "youtube-nocookie.com"
        ? parts[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts", "live"].includes(parts[0])
            ? parts[1]
            : null
        : null;
  return id && VIDEO_ID.test(id) ? id : null;
}

/** "1:05" / "1:02:03" / "1:05.3" to milliseconds, or null. */
export function parseTime(s: string): number | null {
  const m = s.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d))?$/);
  if (!m || Number(m[3]) > 59) return null;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4] ?? 0) * 100;
}

/** Milliseconds to "0:12.3" (or "0:12" without tenths). */
export function formatTime(ms: number, tenths = true): string {
  const t = Math.max(0, tenths ? Math.round(ms / 100) : Math.floor(ms / 1000) * 10);
  const h = Math.floor(t / 36_000);
  const m = Math.floor(t / 600) % 60;
  const s = String(Math.floor(t / 10) % 60).padStart(2, "0");
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${s}${tenths ? `.${t % 10}` : ""}`;
}

export type Segment = { startMs: number; endMs: number; script: string };

// YouTube also copies the spoken form of each timestamp ("1 phút, 5 giây"), on a line of its own.
const SPOKEN_TIME = /^(?:\d+\s*(?:giờ|phút|giây|hours?|minutes?|seconds?)[\s,]*)+$/i;

/**
 * Reads a transcript copied from YouTube: a timestamp, then its text on the same line or the next ones.
 * Each segment ends where the next begins. Lines that fit nowhere are reported by number, never dropped silently.
 */
export function parseTranscript(text: string, durationMs: number): { segments: Segment[]; badLines: number[] } {
  const found: { startMs: number; script: string; line: number }[] = [];
  const badLines: number[] = [];
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})(?!\d)\s*(.*)$/);
    const at = m && parseTime(m[1]);
    if (m && at !== null) found.push({ startMs: at, script: m[2], line: i + 1 });
    else if (!found.length) badLines.push(i + 1);
    else if (!SPOKEN_TIME.test(line)) found[found.length - 1].script += line;
  });

  const segments: Segment[] = [];
  found.forEach((f, i) => {
    // The next *later* start: YouTube can give two short segments the same second.
    const next = found.slice(i + 1).find((n) => n.startMs > f.startMs)?.startMs;
    const endMs = next ?? (durationMs > f.startMs ? durationMs : f.startMs + 5000);
    const prev = segments.at(-1);
    if (!f.script || (prev && f.startMs < prev.startMs)) badLines.push(f.line);
    else if (prev && prev.startMs === f.startMs) prev.script += f.script;
    else segments.push({ startMs: f.startMs, endMs, script: f.script });
  });
  return { segments, badLines: badLines.sort((a, b) => a - b) };
}

/** Moves a cut out of a 漢字{かんじ} group, to its end. */
function safeCut(script: string, at: number): number {
  for (const m of script.matchAll(/[々一-鿿]+\{[^}]*\}|\{[^}]*\}/g)) {
    if (at > m.index && at < m.index + m[0].length) return m.index + m[0].length;
  }
  return at;
}

/**
 * Splits a sentence at a caret position. The time in between is a guess from the text length,
 * for the author to correct. Null when one side would be empty.
 */
export function splitSentence<T extends Segment>(s: T, caret: number): [T, Segment] | null {
  const at = safeCut(s.script, caret);
  const a = s.script.slice(0, at).trim();
  const b = s.script.slice(at).trim();
  if (!a || !b) return null;
  const share = plain(a).length / (plain(a).length + plain(b).length);
  const mid = Math.round(s.startMs + (s.endMs - s.startMs) * share);
  return [
    { ...s, script: a, endMs: mid },
    { startMs: mid, endMs: s.endMs, script: b },
  ];
}

/** How long to stop after a sentence so the learner can repeat it at the speed they heard it. */
export const pauseMs = (s: { startMs: number; endMs: number; pauseFactor: number }, rate: number) =>
  Math.round(((s.endMs - s.startMs) / rate) * s.pauseFactor);

/** The slow speed to use when the player refuses 0.8: the nearest one it lists below 1, or null. */
export function pickSlowRate(available: readonly number[]): number | null {
  const slow = available.filter((r) => r > 0 && r < 1);
  return slow.length ? slow.reduce((a, b) => (Math.abs(b - 0.8) < Math.abs(a - 0.8) ? b : a)) : null;
}

/**
 * Moves the start and/or end of sentence i. Pasted sentences touch each other, so a neighbour that
 * shared the moved boundary moves with it instead of ending up overlapped.
 */
export function setTimes<T extends Segment>(list: T[], i: number, to: { startMs?: number; endMs?: number }): T[] {
  const old = list[i];
  const cur = { ...old, ...to };
  return list.map((s, j) => {
    if (j === i) return cur;
    if (j === i - 1 && s.endMs === old.startMs && cur.startMs < s.endMs) return { ...s, endMs: cur.startMs };
    if (j === i + 1 && s.startMs === old.endMs && cur.endMs > s.startMs) return { ...s, startMs: cur.endMs };
    return s;
  });
}
