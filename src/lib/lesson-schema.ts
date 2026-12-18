import { z } from "zod";

/**
 * Canonical lesson format. Kept compatible with the JSON used by the original
 * "Học tiếng Nhật theo bài.html" prototype so old exports and AI prompts still import.
 */

export const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
export const levelSchema = z.enum(LEVELS);

const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).optional().default("");

export const vocabSchema = z.object({
  w: text(100).min(1, "Thiếu từ (w)"),
  r: optText(100),
  pos: optText(100),
  m: text(300).min(1, "Thiếu nghĩa (m)"),
  hv: optText(100),
  lvl: z.union([levelSchema, z.literal("")]).optional().default(""),
  ex: optText(500),
  exv: optText(500),
  /** Wrong readings for the Kanji quiz (optional). */
  dr: z.array(text(100)).max(10).optional().default([]),
  /** Wrong kanji spellings for the Kanji quiz (optional). */
  dk: z.array(text(100)).max(10).optional().default([]),
});

export const grammarSchema = z.object({
  p: text(200).min(1, "Thiếu mẫu ngữ pháp (p)"),
  f: optText(300),
  m: optText(300),
  n: optText(1000),
  ex: optText(500),
  exv: optText(500),
  cf: optText(1000),
});

export const grammarQuizSchema = z
  .object({
    ctx: optText(200),
    q: text(300).min(1, "Thiếu câu hỏi (q)"),
    o: z.array(text(200).min(1)).min(2).max(6),
    a: z.number().int().min(0),
    ex: optText(1000),
  })
  .refine((q) => q.a < q.o.length, { message: "Đáp án (a) nằm ngoài danh sách lựa chọn (o)", path: ["a"] });

export const translationSchema = z.object({
  vi: text(500).min(1, "Thiếu câu tiếng Việt (vi)"),
  ja: text(500).min(1, "Thiếu đáp án tiếng Nhật (ja)"),
  keys: z
    .array(z.object({ k: text(100).min(1), d: optText(300) }))
    .max(20)
    .optional()
    .default([]),
});

export const lessonInputSchema = z.object({
  no: z.coerce.number().int().min(0).max(9999).optional(),
  title: text(200).min(1, "Thiếu tên bài (title)"),
  titleJa: optText(200),
  level: levelSchema.optional().default("N3"),
  topic: optText(300),
  source: optText(300),
  vocab: z.array(vocabSchema).min(1, "Cần ít nhất 1 từ vựng").max(500),
  grammar: z.array(grammarSchema).max(100).optional().default([]),
  gquiz: z.array(grammarQuizSchema).max(200).optional().default([]),
  trans: z.array(translationSchema).max(200).optional().default([]),
});

export type LessonInput = z.input<typeof lessonInputSchema>;
export type Lesson = z.output<typeof lessonInputSchema>;
export type Vocab = z.output<typeof vocabSchema>;
export type Grammar = z.output<typeof grammarSchema>;
export type GrammarQuiz = z.output<typeof grammarQuizSchema>;
export type Translation = z.output<typeof translationSchema>;
