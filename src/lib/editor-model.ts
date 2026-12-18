import { z } from "zod";
import { describeIssue } from "./import/json";
import type { TableRow } from "./import/delimited";
import { LEVELS, lessonInputSchema, type Lesson, type LessonInput } from "./lesson-schema";

/**
 * Form state of the lesson editor. Everything is a string so inputs stay controlled;
 * `key` is a client-side row key, `id` the database id of a row that already exists
 * (kept on save so the user's progress on that word/sentence survives an edit).
 */

export type Level = (typeof LEVELS)[number];

export type EVocab = {
  key: string;
  id?: string;
  w: string;
  r: string;
  pos: string;
  m: string;
  hv: string;
  lvl: string;
  ex: string;
  exv: string;
  /** Kanji-quiz distractors, comma separated. */
  dr: string;
  dk: string;
};
export type EGrammar = { key: string; id?: string; p: string; f: string; m: string; n: string; ex: string; exv: string; cf: string };
export type EQuiz = { key: string; id?: string; ctx: string; q: string; o: [string, string, string, string]; a: number; ex: string };
export type ETrans = { key: string; id?: string; vi: string; ja: string; keys: { k: string; d: string }[] };

export type EditorLesson = {
  no: string;
  title: string;
  titleJa: string;
  level: Level;
  topic: string;
  source: string;
  vocab: EVocab[];
  grammar: EGrammar[];
  gquiz: EQuiz[];
  trans: ETrans[];
};

export const STEPS = [
  { key: "info", label: "Thông tin bài" },
  { key: "vocab", label: "Từ vựng" },
  { key: "grammar", label: "Ngữ pháp" },
  { key: "gquiz", label: "Quiz ngữ pháp" },
  { key: "trans", label: "Luyện dịch" },
  { key: "preview", label: "Xem trước & Lưu" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

const newKey = () => crypto.randomUUID();

export const emptyVocab = (): EVocab => ({ key: newKey(), w: "", r: "", pos: "", m: "", hv: "", lvl: "", ex: "", exv: "", dr: "", dk: "" });
export const emptyGrammar = (): EGrammar => ({ key: newKey(), p: "", f: "", m: "", n: "", ex: "", exv: "", cf: "" });
export const emptyQuiz = (): EQuiz => ({ key: newKey(), ctx: "", q: "", o: ["", "", "", ""], a: 0, ex: "" });
export const emptyTrans = (): ETrans => ({ key: newKey(), vi: "", ja: "", keys: [] });

export const emptyLesson = (): EditorLesson => ({
  no: "",
  title: "",
  titleJa: "",
  level: "N3",
  topic: "",
  source: "",
  vocab: [emptyVocab(), emptyVocab(), emptyVocab()],
  grammar: [],
  gquiz: [],
  trans: [],
});

const list = (s: string) =>
  s
    .split(/[,、，]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** A lesson (from JSON import or the database) as editor state. Ids are kept only when given. */
type WithId<T> = T & { id?: string };
/** A parsed lesson, or one read from the database (rows carry ids, `lvl` is a plain string). */
export type LessonSource = Omit<Lesson, "vocab" | "grammar" | "gquiz" | "trans" | "no"> & {
  no?: number | null;
  vocab: WithId<Omit<Lesson["vocab"][number], "lvl"> & { lvl: string }>[];
  grammar: WithId<Lesson["grammar"][number]>[];
  gquiz: WithId<Lesson["gquiz"][number]>[];
  trans: WithId<Lesson["trans"][number]>[];
};

export function fromLesson(l: LessonSource): EditorLesson {
  return {
    no: l.no == null ? "" : String(l.no),
    title: l.title,
    titleJa: l.titleJa,
    level: l.level,
    topic: l.topic,
    source: l.source,
    vocab: l.vocab.map((v) => ({
      key: newKey(),
      id: v.id,
      w: v.w,
      r: v.r,
      pos: v.pos,
      m: v.m,
      hv: v.hv,
      lvl: v.lvl,
      ex: v.ex,
      exv: v.exv,
      dr: v.dr.join(", "),
      dk: v.dk.join(", "),
    })),
    grammar: l.grammar.map((g) => ({ key: newKey(), id: g.id, p: g.p, f: g.f, m: g.m, n: g.n, ex: g.ex, exv: g.exv, cf: g.cf })),
    gquiz: l.gquiz.map((q) => {
      const o = [...q.o.slice(0, 4), "", "", "", ""].slice(0, 4) as EQuiz["o"];
      return { key: newKey(), id: q.id, ctx: q.ctx, q: q.q, o, a: Math.min(q.a, 3), ex: q.ex };
    }),
    trans: l.trans.map((t) => ({ key: newKey(), id: t.id, vi: t.vi, ja: t.ja, keys: t.keys.map((k) => ({ ...k })) })),
  };
}

/** Rows from a pasted vocabulary table, as editor rows. */
export const vocabFromTable = (rows: TableRow[]): EVocab[] => rows.map((r) => ({ ...emptyVocab(), ...r }));

const isBlank = (o: object): boolean =>
  Object.entries(o).every(([k, v]) =>
    k === "key" || k === "id" || k === "a"
      ? true
      : Array.isArray(v)
        ? v.every((x) => (typeof x === "string" ? !x.trim() : isBlank(x)))
        : !String(v).trim(),
  );

/** Is a vocabulary row still empty (nothing typed)? */
export const isBlankVocab = (v: EVocab) => isBlank(v);

export type SavePayload = {
  lesson: LessonInput;
  /** Database id for each saved row (same order), or null for new rows. */
  ids: { vocab: (string | null)[]; grammar: (string | null)[]; gquiz: (string | null)[]; trans: (string | null)[] };
};

type Kept<T> = { row: T; index: number }[];
const keep = <T extends object>(rows: T[]): Kept<T> =>
  rows.map((row, index) => ({ row, index })).filter(({ row }) => !isBlank(row));

/**
 * Editor state → lesson input. Blank rows are dropped; quiz options that are empty are
 * removed and the answer index moves with them.
 */
export function toPayload(e: EditorLesson): SavePayload & { rowIndex: Record<"vocab" | "grammar" | "gquiz" | "trans", number[]> } {
  const vocab = keep(e.vocab);
  const grammar = keep(e.grammar);
  const gquiz = keep(e.gquiz);
  const trans = keep(e.trans);
  const no = e.no.trim();

  const lesson: LessonInput = {
    ...(no ? { no: Number(no) } : {}),
    title: e.title,
    titleJa: e.titleJa,
    level: e.level,
    topic: e.topic,
    source: e.source,
    vocab: vocab.map(({ row: v }) => ({
      w: v.w,
      r: v.r,
      pos: v.pos,
      m: v.m,
      hv: v.hv,
      lvl: (LEVELS as readonly string[]).includes(v.lvl.trim().toUpperCase()) ? (v.lvl.trim().toUpperCase() as Level) : "",
      ex: v.ex,
      exv: v.exv,
      dr: list(v.dr),
      dk: list(v.dk),
    })),
    grammar: grammar.map(({ row: g }) => ({ p: g.p, f: g.f, m: g.m, n: g.n, ex: g.ex, exv: g.exv, cf: g.cf })),
    gquiz: gquiz.map(({ row: q }) => {
      const filled = q.o.map((text, i) => ({ text, i })).filter((x) => x.text.trim());
      const a = filled.findIndex((x) => x.i === q.a);
      return { ctx: q.ctx, q: q.q, o: filled.map((x) => x.text), a: a < 0 ? 99 : a, ex: q.ex };
    }),
    trans: trans.map(({ row: t }) => ({
      vi: t.vi,
      ja: t.ja,
      keys: t.keys.filter((k) => k.k.trim()).map((k) => ({ k: k.k, d: k.d })),
    })),
  };

  const ids = <T extends { id?: string }>(rows: Kept<T>) => rows.map(({ row }) => row.id ?? null);
  return {
    lesson,
    ids: { vocab: ids(vocab), grammar: ids(grammar), gquiz: ids(gquiz), trans: ids(trans) },
    rowIndex: {
      vocab: vocab.map((x) => x.index),
      grammar: grammar.map((x) => x.index),
      gquiz: gquiz.map((x) => x.index),
      trans: trans.map((x) => x.index),
    },
  };
}

export type EditorIssue = { step: StepKey; row: number | null; message: string };

const SECTION_LABEL = { vocab: "Từ vựng", grammar: "Ngữ pháp", gquiz: "Quiz ngữ pháp", trans: "Luyện dịch" } as const;

/** Validates the editor state with the canonical lesson schema; issues point to a step and row. */
export function validateEditor(e: EditorLesson): { lesson: Lesson | null; issues: EditorIssue[] } {
  const { lesson, rowIndex } = toPayload(e);
  const r = lessonInputSchema.safeParse(lesson);
  if (r.success) return { lesson: r.data, issues: [] };
  const issues = r.error.issues.map((iss): EditorIssue => {
    const [section, idx] = iss.path;
    if (typeof section === "string" && section in SECTION_LABEL) {
      const s = section as keyof typeof SECTION_LABEL;
      if (typeof idx === "number") {
        const row = rowIndex[s][idx];
        const field = iss.path.slice(2);
        const what = describeIssue({ ...iss, path: field });
        return { step: s, row, message: `${SECTION_LABEL[s]} dòng ${row + 1}: ${what}` };
      }
      return { step: s, row: null, message: `${SECTION_LABEL[s]}: ${iss.message}` };
    }
    return { step: "info", row: null, message: iss.message };
  });
  return { lesson: null, issues };
}

/* ---------- Drafts (stored as JSON in lesson_drafts) ---------- */

const s = (max: number) => z.string().max(max);
/** Loose shape check for a stored draft; anything else is ignored rather than trusted. */
export const editorLessonSchema = z.object({
  no: s(10),
  title: s(200),
  titleJa: s(200),
  level: z.enum(LEVELS),
  topic: s(300),
  source: s(300),
  vocab: z
    .array(
      z.object({
        key: s(64), id: s(64).optional(), w: s(100), r: s(100), pos: s(100), m: s(300), hv: s(100), lvl: s(10),
        ex: s(500), exv: s(500), dr: s(1000), dk: s(1000),
      }),
    )
    .max(500),
  grammar: z
    .array(z.object({ key: s(64), id: s(64).optional(), p: s(200), f: s(300), m: s(300), n: s(1000), ex: s(500), exv: s(500), cf: s(1000) }))
    .max(100),
  gquiz: z
    .array(
      z.object({
        key: s(64), id: s(64).optional(), ctx: s(200), q: s(300),
        o: z.tuple([s(200), s(200), s(200), s(200)]), a: z.number().int().min(0).max(3), ex: s(1000),
      }),
    )
    .max(200),
  trans: z
    .array(
      z.object({
        key: s(64), id: s(64).optional(), vi: s(500), ja: s(500),
        keys: z.array(z.object({ k: s(100), d: s(300) })).max(20),
      }),
    )
    .max(200),
});

export const LEVELS_LIST = LEVELS;
