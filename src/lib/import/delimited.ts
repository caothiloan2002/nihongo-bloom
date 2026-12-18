import { hasKanji } from "../text";

/**
 * Vocabulary tables pasted from Excel, Google Sheets, Quizlet or Anki.
 * Pattern from Anki/Quizlet importers: guess the delimiter and the columns,
 * let the user correct both, and preview every row before adding.
 */

export type Delimiter = "\t" | "," | ";";
export const DELIMITERS: { value: Delimiter; label: string }[] = [
  { value: "\t", label: "Tab (Excel, Sheets)" },
  { value: ",", label: "Dấu phẩy (CSV)" },
  { value: ";", label: "Dấu chấm phẩy" },
];

export const VOCAB_FIELDS = [
  { key: "w", label: "Từ" },
  { key: "r", label: "Cách đọc" },
  { key: "m", label: "Nghĩa" },
  { key: "hv", label: "Hán Việt" },
  { key: "pos", label: "Loại từ" },
  { key: "lvl", label: "Cấp độ" },
  { key: "ex", label: "Ví dụ" },
  { key: "exv", label: "Nghĩa ví dụ" },
] as const;
export type VocabField = (typeof VOCAB_FIELDS)[number]["key"];
/** A column is mapped to a field, or skipped. */
export type ColumnMap = (VocabField | "")[];

export type TableRow = Partial<Record<VocabField, string>>;

/** Picks the delimiter that splits the first lines most consistently. Tab wins ties (spreadsheets). */
export function detectDelimiter(text: string): Delimiter {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  if (!lines.length) return "\t";
  let best: Delimiter = "\t";
  let bestScore = 0;
  for (const d of ["\t", ";", ","] as Delimiter[]) {
    const counts = lines.map((l) => parseLine(l, d).length - 1);
    const withIt = counts.filter((c) => c > 0).length;
    // Lines that contain the delimiter, weighted by how consistent the column count is.
    const consistent = counts.filter((c) => c === counts[0]).length;
    const score = withIt * 2 + consistent;
    if (withIt > 0 && score > bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

/** Splits one line, honouring "quoted, fields" and "" escapes (CSV). */
function parseLine(line: string, d: Delimiter): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === "") {
      quoted = true;
      cur = "";
    } else if (c === d) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/** Rows of cells; blank lines are dropped. */
export function parseDelimited(text: string, d: Delimiter): string[][] {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => parseLine(l, d));
}

const HEADER_WORDS: Record<VocabField, RegExp> = {
  w: /^(từ( vựng)?|word|term|kanji|front|単語|語彙|言葉|漢字)$/i,
  r: /^(cách đọc|đọc|phiên âm|reading|kana|hiragana|furigana|読み|よみ|読み方)$/i,
  m: /^(nghĩa|ý nghĩa|meaning|definition|back|tiếng việt|意味)$/i,
  hv: /^(hán việt|âm hán việt|hv|sino[- ]?vietnamese)$/i,
  pos: /^(loại từ|từ loại|pos|part of speech|品詞)$/i,
  lvl: /^(cấp( độ)?|level|jlpt|レベル)$/i,
  ex: /^(ví dụ|câu ví dụ|example|sentence|例文|例)$/i,
  exv: /^(nghĩa ví dụ|dịch ví dụ|dịch|translation|example meaning)$/i,
};

const isKana = (s: string) => /^[\u3040-\u30ff\u30fc・ー\s]+$/.test(s);
const isJapanese = (s: string) => /[\u3040-\u30ff\u3400-\u9fff]/.test(s);

/**
 * Guesses whether the first row is a header and which field each column holds.
 * With a header, names decide; otherwise the content does (kanji → word, kana → reading,
 * Latin → meaning, a Japanese sentence → example).
 */
export function guessColumns(rows: string[][]): { hasHeader: boolean; map: ColumnMap } {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const first = rows[0] ?? [];
  const fromHeader: ColumnMap = Array.from({ length: width }, (_, i) => {
    const cell = (first[i] ?? "").trim();
    const hit = (Object.keys(HEADER_WORDS) as VocabField[]).find((f) => HEADER_WORDS[f].test(cell));
    return hit ?? "";
  });
  if (fromHeader.filter(Boolean).length >= 2) return { hasHeader: true, map: dedupe(fromHeader) };

  const sample = rows.slice(0, 30);
  const map: ColumnMap = Array.from({ length: width }, () => "");
  const used = new Set<VocabField>();
  const take = (i: number, f: VocabField) => {
    if (!used.has(f) && !map[i]) {
      map[i] = f;
      used.add(f);
    }
  };
  const share = (i: number, test: (s: string) => boolean) => {
    const cells = sample.map((r) => r[i] ?? "").filter(Boolean);
    return cells.length ? cells.filter(test).length / cells.length : 0;
  };
  const avgLen = (i: number) => {
    const cells = sample.map((r) => r[i] ?? "").filter(Boolean);
    return cells.length ? cells.reduce((n, c) => n + c.length, 0) / cells.length : 0;
  };

  for (let i = 0; i < width; i++) {
    if (share(i, isJapanese) >= 0.6 && avgLen(i) > 12) take(i, "ex");
    else if (share(i, hasKanji) >= 0.5) take(i, "w");
    else if (share(i, isKana) >= 0.8) take(i, used.has("w") ? "r" : "w");
  }
  // Remaining Latin columns, in the usual order of a vocabulary sheet.
  const rest: VocabField[] = ["m", "hv", "exv", "pos"];
  for (let i = 0; i < width; i++) {
    if (map[i]) continue;
    const f = rest.find((x) => !used.has(x));
    if (f) take(i, f);
  }
  return { hasHeader: false, map };
}

/** A field may be mapped to one column only; later duplicates are skipped. */
function dedupe(map: ColumnMap): ColumnMap {
  const seen = new Set<string>();
  return map.map((f) => {
    if (!f || seen.has(f)) return "";
    seen.add(f);
    return f;
  });
}

export type MappedRow = { row: TableRow; error: string | null };

/** Applies a column mapping. A row needs a word and a meaning (as in the lesson schema). */
export function mapRows(rows: string[][], map: ColumnMap, hasHeader: boolean): MappedRow[] {
  return rows.slice(hasHeader ? 1 : 0).map((cells) => {
    const row: TableRow = {};
    map.forEach((f, i) => {
      const v = (cells[i] ?? "").trim();
      if (f && v) row[f] = v.slice(0, 500);
    });
    const missing = [!row.w && "từ", !row.m && "nghĩa"].filter(Boolean);
    return { row, error: missing.length ? `Thiếu ${missing.join(" và ")}` : null };
  });
}
