"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  createListening,
  deleteListening,
  deleteListeningDraft,
  markSentencePractised,
  saveListeningDraft,
  updateListening,
} from "@/db/queries/listening";
import { describeIssue, MAX_IMPORT_BYTES } from "@/lib/import/json";
import { editorListeningSchema, listeningLessonSchema } from "@/lib/listening-schema";
import { requireUser } from "@/lib/session";

// Listening actions: requireUser() -> size + Zod check -> ownership-checked query.

const idSchema = z.string().min(1).max(64);
const tooBig = (data: unknown) => JSON.stringify(data ?? null).length > MAX_IMPORT_BYTES;

type Result = { ok: boolean };

/** Creates (lessonId = null) or updates a listening lesson, clears its draft, then opens it. */
export async function saveListeningAction(lessonId: string | null, data: unknown): Promise<{ ok: false; errors: string[] }> {
  const user = await requireUser();
  const idCheck = idSchema.nullable().safeParse(lessonId);
  if (!idCheck.success || tooBig(data)) return { ok: false, errors: ["Dữ liệu không hợp lệ hoặc quá lớn."] };
  const input = listeningLessonSchema.safeParse(data);
  if (!input.success) return { ok: false, errors: input.error.issues.slice(0, 20).map(describeIssue) };

  let id = idCheck.data;
  if (id) {
    if (!(await updateListening(user.id, id, input.data))) return { ok: false, errors: ["Không tìm thấy bài nghe này."] };
  } else {
    id = await createListening(user.id, input.data);
  }
  await deleteListeningDraft(user.id, idCheck.data);
  redirect(`/listening/${id}`);
}

/** Autosave (debounced on the client). */
export async function saveListeningDraftAction(lessonId: string | null, data: unknown): Promise<Result> {
  const user = await requireUser();
  const idCheck = idSchema.nullable().safeParse(lessonId);
  if (!idCheck.success || tooBig(data)) return { ok: false };
  const draft = editorListeningSchema.safeParse(data);
  if (!draft.success) return { ok: false };
  return { ok: await saveListeningDraft(user.id, idCheck.data, draft.data) };
}

export async function discardListeningDraftAction(lessonId: string | null): Promise<Result> {
  const user = await requireUser();
  const idCheck = idSchema.nullable().safeParse(lessonId);
  if (!idCheck.success) return { ok: false };
  await deleteListeningDraft(user.id, idCheck.data);
  return { ok: true };
}

export async function deleteListeningAction(lessonId: string): Promise<Result> {
  const user = await requireUser();
  const id = idSchema.safeParse(lessonId);
  if (!id.success || !(await deleteListening(user.id, id.data))) return { ok: false };
  redirect("/listening");
}

export async function markSentencePractisedAction(lessonId: string, sentenceId: string): Promise<Result> {
  const user = await requireUser();
  const input = z.tuple([idSchema, idSchema]).safeParse([lessonId, sentenceId]);
  if (!input.success || !(await markSentencePractised(user.id, ...input.data))) return { ok: false };
  return { ok: true };
}
