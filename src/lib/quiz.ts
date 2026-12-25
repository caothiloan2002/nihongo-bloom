import { hasKanji } from "./text";

const RANK: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };

export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type QuizVocab = { id: string; w: string; r: string; m: string; lvl: string; dr: string[]; dk: string[] };

export type KanjiQuestion<V extends QuizVocab = QuizVocab> = {
  v: V;
  /** 0: kanji -> pick the reading. 1: reading + meaning -> pick the kanji. */
  type: 0 | 1;
  right: string;
  opts: string[];
};

/**
 * Up to 12 questions alternating the two types. Prefers N3+ words; falls back to every
 * word with kanji and a reading. Wrong options come from the word's own distractors first,
 * then from other words in the lesson.
 */
export function buildKanjiQuiz<V extends QuizVocab>(vocab: readonly V[], rand: () => number = Math.random) {
  let items = vocab.filter((v) => hasKanji(v.w) && v.r && (RANK[v.lvl] ?? 0) >= 3);
  if (items.length < 4) items = vocab.filter((v) => hasKanji(v.w) && v.r);

  return shuffle(items, rand)
    .slice(0, 12)
    .map((v, i): KanjiQuestion<V> => {
      const type = (i % 2) as 0 | 1;
      const pick = (x: V) => (type ? x.w : x.r);
      const right = pick(v);
      const others = shuffle(
        items.filter((x) => x !== v).map(pick),
        rand,
      );
      const wrong = [...new Set([...(type ? v.dk : v.dr), ...others])].filter((x) => x && x !== right).slice(0, 3);
      return { v, type, right, opts: shuffle([right, ...wrong], rand) };
    });
}

const BLANK = /（　）|\(\s*\)/;

/** The text around a question's blank. A highlight that spans the blank is dropped, as its two halves would show as "[[" and "]]". */
export const splitBlank = (q: string): string[] =>
  q.replace(/\[\[(.+?)\]\]/g, (all, inner: string) => (BLANK.test(inner) ? inner : all)).split(BLANK);

export type GrammarQuizItem = { id: string; ctx: string; q: string; o: string[]; a: number; ex: string };
export type GrammarQuestion = GrammarQuizItem & { right: string; opts: string[] };

export function buildGrammarQuiz(items: readonly GrammarQuizItem[], rand: () => number = Math.random): GrammarQuestion[] {
  return items.map((q) => ({ ...q, right: q.o[q.a], opts: shuffle(q.o, rand) }));
}

export const percent = (score: number, total: number) => Math.round((score / Math.max(1, total)) * 100);

export function resultMessage(pct: number) {
  if (pct >= 90) return "Xuất sắc! Bạn đã nắm rất chắc phần này.";
  if (pct >= 70) return "Tốt lắm! Ôn thêm vài chỗ sai là ổn.";
  if (pct >= 50) return "Khá ổn. Xem lại phần giải thích rồi làm lại nhé.";
  return "Cần ôn thêm. Học lại từ vựng / ngữ pháp rồi thử lần nữa.";
}
