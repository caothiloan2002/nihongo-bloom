import { norm, plain } from "./text";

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

// YouTube also copies the spoken form of each timestamp ("1 phút, 5 giây"): on a line of its own,
// or glued between the timestamp and the text ("1:051 phút, 5 giâyこんにちは").
const SPOKEN_TIME = /^(?:\d+\s*(?:giờ|phút|giây|hours?|minutes?|seconds?)[\s,]*)+/i;

function spokenMs(s: string): number {
  let sec = 0;
  for (const [, n, unit] of s.matchAll(/(\d+)\s*(giờ|phút|giây|hour|minute|second)/gi))
    sec += Number(n) * (/^(giờ|hour)$/i.test(unit) ? 3600 : /^(phút|minute)$/i.test(unit) ? 60 : 1);
  return sec * 1000;
}

/** A transcript line that starts with a timestamp, without the timestamp's spoken form. Null for any other line. */
function timedLine(line: string): { startMs: number; script: string } | null {
  const m = line.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})(.*)$/);
  const startMs = m && parseTime(m[1]);
  if (!m || startMs === null) return null;
  const rest = m[2].trimStart();
  const spoken = rest.match(SPOKEN_TIME)?.[0];
  if (spoken && spokenMs(spoken) === startMs) return { startMs, script: rest.slice(spoken.length) };
  return /^\d/.test(m[2]) ? null : { startMs, script: rest };
}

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
    const timed = timedLine(line);
    if (timed) found.push({ ...timed, line: i + 1 });
    else if (!found.length) badLines.push(i + 1);
    else if (line.replace(SPOKEN_TIME, "")) found[found.length - 1].script += line;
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

/* ---------- Turning automatic captions into sentences ---------- */

const SOUND_TAG = /\[(?:音楽|拍手|笑い?|music|applause|laughter)\]/gi;
const POLITE_END = /(?:です|ます|でした|ました|ません|でしょう|ましょう|ください|下さい|なさい)(?:よね|[かねよ])?$/;
const PUNCTUATED = /[。！？!?][」』）)]*$/;
/** Words that carry on the sentence even after です/ます. */
const CARRIES_ON = /^(?:よね$|[かがねよ]$|が(?!ん)|けど|けれど|から|ので|のに|という|といっ|と言|と思)/;
/** Without a recognisable sentence end (plain style), stop joining here. */
const MAX_JOINED_MS = 20_000;
/** A silence this long ends the sentence too. */
const PAUSE_MS = 2000;
/** A caption lasts until the next one, silence included. Slower than this is not speech any more. */
const longestSpeechMs = (chars: number) => 2000 + chars * 400;

/** Captions break lines mid-word, so a space only means something between two Latin words. */
const join = (a: string, b: string) => (/[a-z0-9]$/i.test(a) && /^[a-z0-9]/i.test(b) ? `${a} ${b}` : a + b);

/** Joins caption pieces up to each sentence end. Times inside a caption are a guess from the text length. */
function toSentences(captions: Segment[]): Segment[] {
  const pieces = captions.flatMap((c) => {
    const parts = c.script.replace(SOUND_TAG, " ").replace(/[。！？!?]+[」』）)]*/g, "$& ").split(/\s+/).filter(Boolean);
    const total = parts.join("").length;
    const length = Math.min(c.endMs - c.startMs, longestSpeechMs(total));
    let done = 0;
    return parts.map((script) => {
      const at = (n: number) => Math.round(c.startMs + (length * n) / total);
      const startMs = at(done);
      done += script.length;
      return { startMs, endMs: at(done), script };
    });
  });

  const out: Segment[] = [];
  let open: Segment | null = null;
  pieces.forEach((p, i) => {
    if (open && (p.startMs - open.endMs >= PAUSE_MS || p.endMs - open.startMs > MAX_JOINED_MS)) {
      out.push(open);
      open = null;
    }
    const cur: Segment = open ? { startMs: open.startMs, endMs: p.endMs, script: join(open.script, p.script) } : p;
    const next = pieces[i + 1]?.script ?? "";
    // "行きます 行きますが": a word said twice is not a sentence end.
    const polite = POLITE_END.test(cur.script) && !CARRIES_ON.test(next) && !next.startsWith(cur.script.slice(-4));
    if (polite || PUNCTUATED.test(cur.script)) {
      out.push(polite ? { ...cur, script: `${cur.script}。` } : cur);
      open = null;
    } else open = cur;
  });
  if (open) out.push(open);
  return out;
}

/** 0 to 1: how much of two texts is the same, allowing for characters the captions heard differently. */
function likeness(a: string, b: string): number {
  const pairs = (s: string) => {
    const t = norm(s);
    return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
  };
  const [x, y] = [pairs(a), pairs(b)];
  const left = [...y];
  const same = x.filter((p) => {
    const i = left.indexOf(p);
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  }).length;
  return (2 * same) / (x.length + y.length || 1);
}

type TimeRange = { startMs: number; endMs: number };

/**
 * Textbook audio reads a passage, asks questions (問題1…), then reads the whole passage again.
 * Keeps the first reading. Only a passage repeated from its beginning counts, so a chorus stays.
 */
function firstReadings(list: Segment[]): { kept: Segment[]; dropped: TimeRange[] } {
  for (let from = 0; from < 3; from++) {
    for (let again = from + 3; again < list.length; again++) {
      if (likeness(list[from].script, list[again].script) < 0.6) continue;
      const question = list.findIndex((s, i) => i > from && i < again && /^問題\s*[\d０-９一二三]/.test(s.script));
      const passage = list.slice(from, question < 0 ? again : question);
      if (passage.length < 3) continue;
      const text = (l: Segment[]) => l.map((s) => s.script).join("");
      // Where a reading that starts at `at` ends, or `at` if there is none. It may be cut into more or fewer sentences.
      const readingEnd = (at: number) => {
        let best = { end: at, score: 0.8 };
        for (let end = at + 1; end <= Math.min(list.length, at + passage.length * 2); end++) {
          const score = likeness(text(passage), text(list.slice(at, end)));
          if (score > best.score) best = { end, score };
        }
        return best.end;
      };
      let next = readingEnd(again);
      if (next === again) continue;
      for (let end = readingEnd(next); end > next; end = readingEnd(next)) next = end;
      const rest = firstReadings(list.slice(next));
      return {
        kept: [...list.slice(0, from + passage.length), ...rest.kept],
        dropped: [{ startMs: list[from + passage.length].startMs, endMs: list[next - 1].endMs }, ...rest.dropped],
      };
    }
  }
  return { kept: list, dropped: [] };
}

/** Whole sentences out of raw captions, each passage once. `dropped` lists the time ranges left out. */
export function tidyTranscript(captions: Segment[]): { segments: Segment[]; dropped: TimeRange[] } {
  const { kept, dropped } = firstReadings(toSentences(captions));
  const segments = kept.map((s, i) =>
    // The track number read out before the text ("1おはよう"), but not "1つ", "1か月", "1の".
    i === 0 ? { ...s, script: s.script.replace(/^(?!\d+[つかとはのでにがを])\d{1,2}(?=[ぁ-ん])/, "") } : s,
  );
  return { segments, dropped };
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
