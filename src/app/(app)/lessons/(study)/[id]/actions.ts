"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteLesson, setLessonShare } from "@/db/queries/lessons";
import { recordQuizScore, saveTranslation, setLessonStatus, setVocabState } from "@/db/queries/progress";
import { usernameSchema } from "@/lib/accounts";
import { requireAdmin, requireUser } from "@/lib/session";

// Every action: requireUser() -> validate input -> ownership-checked query.
// They return { ok } instead of throwing so the client can show a toast.

const id = z.string().min(1).max(64);
type Result = { ok: boolean };

export async function setStatusAction(lessonId: string, status: string): Promise<Result> {
  const user = await requireUser();
  const input = z.object({ lessonId: id, status: z.enum(["new", "doing", "done"]) }).safeParse({ lessonId, status });
  if (!input.success) return { ok: false };
  const ok = await setLessonStatus(user.id, input.data.lessonId, input.data.status);
  if (ok) refresh(); // the lesson list shows the status
  return { ok };
}

export async function setVocabStateAction(lessonId: string, vocabId: string, state: string | null): Promise<Result> {
  const user = await requireUser();
  const input = z
    .object({ lessonId: id, vocabId: id, state: z.enum(["known", "review"]).nullable() })
    .safeParse({ lessonId, vocabId, state });
  if (!input.success) return { ok: false };
  const ok = await setVocabState(user.id, input.data.lessonId, input.data.vocabId, input.data.state);
  if (ok) refresh(); // the lesson list shows the number of known words
  return { ok };
}

export async function recordQuizScoreAction(lessonId: string, kind: string, pct: number): Promise<Result> {
  const user = await requireUser();
  const input = z
    .object({ lessonId: id, kind: z.enum(["kanji", "grammar"]), pct: z.number().int().min(0).max(100) })
    .safeParse({ lessonId, kind, pct });
  if (!input.success) return { ok: false };
  return { ok: await recordQuizScore(user.id, input.data.lessonId, input.data.kind, input.data.pct) };
}

export async function saveTranslationAction(lessonId: string, translationId: string, answer: string): Promise<Result> {
  const user = await requireUser();
  const input = z
    .object({ lessonId: id, translationId: id, answer: z.string().max(1000) })
    .safeParse({ lessonId, translationId, answer });
  if (!input.success) return { ok: false };
  const d = input.data;
  return { ok: await saveTranslation(user.id, d.lessonId, d.translationId, d.answer) };
}

/** Returns an error message, or null when done. */
export async function setShareAction(lessonId: string, username: string, shared: boolean): Promise<string | null> {
  const admin = await requireAdmin();
  const input = z
    .object({ lessonId: id, username: usernameSchema, shared: z.boolean() })
    .safeParse({ lessonId, username, shared });
  if (!input.success) return "Tên đăng nhập không hợp lệ.";
  const d = input.data;
  const result = await setLessonShare(admin.id, d.lessonId, d.username, d.shared);
  if (result === "no_user") return `Không có tài khoản “${d.username}”.`;
  if (result === "self") return "Bài này đã là của bạn rồi.";
  if (result !== "ok") return "Không tìm thấy bài học.";
  refresh();
  return null;
}

export async function deleteLessonAction(lessonId: string): Promise<Result> {
  const user = await requireUser();
  const input = id.safeParse(lessonId);
  if (!input.success) return { ok: false };
  if (!(await deleteLesson(user.id, input.data))) return { ok: false };
  redirect("/");
}
