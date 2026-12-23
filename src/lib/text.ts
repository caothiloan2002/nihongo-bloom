/**
 * Lesson text markup (same as the original prototype):
 *   [[...]]        highlighted part (the word / grammar being taught)
 *   漢字{かんじ}     furigana for the kanji run right before the braces
 */

const KANJI = "々一-鿿";
const hasKanjiRe = new RegExp(`[${KANJI}]`);

export const hasKanji = (s: string | null | undefined) => hasKanjiRe.test(s ?? "");

/** Text without markup, for speech and comparisons. */
export const plain = (s: string | null | undefined) =>
  String(s ?? "")
    .replace(/\[\[|\]\]/g, "")
    .replace(/\{[^}]*\}/g, "");

export type RubyPart = { text: string; ruby?: string };
export type RichSegment = { highlight: boolean; parts: RubyPart[] };

/** Splits a plain run into text and kanji+furigana parts. */
export function parseRuby(s: string): RubyPart[] {
  const re = new RegExp(`([${KANJI}]+)\\{([^}]+)\\}`, "g");
  const out: RubyPart[] = [];
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], ruby: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** Parses [[highlight]] and 漢字{よみ} markup into segments, without producing any HTML. */
export function parseRich(s: string | null | undefined): RichSegment[] {
  const src = String(s ?? "");
  const out: RichSegment[] = [];
  let last = 0;
  for (const m of src.matchAll(/\[\[(.+?)\]\]/g)) {
    if (m.index > last) out.push({ highlight: false, parts: parseRuby(src.slice(last, m.index)) });
    out.push({ highlight: true, parts: parseRuby(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ highlight: false, parts: parseRuby(src.slice(last)) });
  return out;
}

/** Normalizes a Japanese answer for keyword matching: drops spaces and punctuation. */
export const norm = (s: string | null | undefined) =>
  String(s ?? "").replace(/[\s　。、，,.！!？?「」『』（）()・—\-]/g, "");

/** For search: lowercase and without Vietnamese accents ("Tính cách" -> "tinh cach"). Kana marks (が) are kept. */
export const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").normalize("NFC");
