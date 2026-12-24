import { z } from "zod";
import { levelSchema } from "./lesson-schema";

/** Canonical format of a listening lesson: the editor, the save action and the database all follow it. */

export const MAX_SENTENCES = 100;

const text = (max: number) => z.string().trim().max(max, `Dài hơn ${max} ký tự`);
const optText = (max: number) => text(max).optional().default("");

export const sentenceSchema = z
  .object({
    /** Database id of a sentence that already exists, so progress on it survives an edit. */
    id: z.string().max(64).nullable().optional().default(null),
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    script: text(500).min(1, "Thiếu lời thoại"),
    cuesVi: optText(500),
    pauseFactor: z.number().min(1, "Hệ số dừng từ 1 đến 3").max(3, "Hệ số dừng từ 1 đến 3").optional().default(1.2),
  })
  .superRefine((s, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message, path: ["endMs"] });
    if (s.endMs <= s.startMs) issue("Cuối câu phải sau đầu câu");
    else if (s.endMs - s.startMs < 500) issue("Câu ngắn hơn 0,5 giây");
    else if (s.endMs - s.startMs > 30_000) issue("Câu dài hơn 30 giây");
  });

export const listeningLessonSchema = z
  .object({
    no: z.number().int().min(0).max(9999).optional(),
    title: text(200).min(1, "Thiếu tên bài"),
    titleJa: optText(200),
    level: levelSchema.optional().default("N3"),
    source: optText(300),
    videoId: z.string().regex(/^[\w-]{11}$/, "Thiếu video YouTube"),
    durationMs: z.number().int().min(1, "Chưa đọc được thời lượng video").max(4 * 60 * 60 * 1000, "Video dài hơn 4 giờ"),
    sentences: z.array(sentenceSchema).min(1, "Cần ít nhất 1 câu").max(MAX_SENTENCES, `Tối đa ${MAX_SENTENCES} câu`),
  })
  .superRefine((l, ctx) => {
    l.sentences.forEach((s, i) => {
      // YouTube rounds the duration to a second until the video has played.
      if (l.durationMs > 0 && s.endMs > l.durationMs + 1000)
        ctx.addIssue({ code: "custom", message: "Câu vượt quá cuối video", path: ["sentences", i, "endMs"] });
      if (i > 0 && s.startMs < l.sentences[i - 1].endMs)
        ctx.addIssue({ code: "custom", message: "Câu bị chồng lên câu trước", path: ["sentences", i, "startMs"] });
    });
  });

export type ListeningInput = z.input<typeof listeningLessonSchema>;
export type Listening = z.output<typeof listeningLessonSchema>;

/* ---------- Editor state ---------- */

const raw = (max: number) => z.string().max(max);

/** What the editor holds and autosaves: may be incomplete. `key` is a client-side row key. */
export const editorListeningSchema = z.object({
  no: raw(4),
  title: raw(200),
  titleJa: raw(200),
  level: levelSchema,
  source: raw(300),
  link: raw(500),
  durationMs: z.number().int().min(0),
  sentences: z
    .array(
      z.object({
        key: raw(64),
        id: raw(64).nullable(),
        startMs: z.number().int(),
        endMs: z.number().int(),
        script: raw(2000),
        cuesVi: raw(1000),
        pauseFactor: z.number(),
      }),
    )
    .max(MAX_SENTENCES),
});
export type EditorListening = z.output<typeof editorListeningSchema>;
export type EditorSentence = EditorListening["sentences"][number];
