"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteDraft, saveDraft } from "@/db/queries/drafts";
import { createLesson, updateLesson } from "@/db/queries/lessons";
import { editorLessonSchema } from "@/lib/editor-model";
import { describeIssue, MAX_IMPORT_BYTES } from "@/lib/import/json";
import { lessonInputSchema } from "@/lib/lesson-schema";
import { requireUser } from "@/lib/session";

// Lesson editor actions: requireUser() -> size + Zod check -> ownership-checked query.

const lessonIdSchema = z.string().min(1).max(64).nullable();
const rowIds = z.array(z.string().max(64).nullable()).max(500);
const savePayloadSchema = z.object({
  lesson: lessonInputSchema,
  ids: z.object({ vocab: rowIds, grammar: rowIds, gquiz: rowIds, trans: rowIds }),
});

const tooBig = (data: unknown) => JSON.stringify(data ?? null).length > MAX_IMPORT_BYTES;

export type SaveLessonResult = { ok: false; errors: string[] };

/** Creates (lessonId = null) or updates a lesson, clears its draft, then opens it. */
export async function saveLessonAction(lessonId: string | null, payload: unknown): Promise<SaveLessonResult> {
  const user = await requireUser();
  const idCheck = lessonIdSchema.safeParse(lessonId);
  if (!idCheck.success || tooBig(payload)) return { ok: false, errors: ["Dữ liệu không hợp lệ hoặc quá lớn."] };

  const input = savePayloadSchema.safeParse(payload);
  if (!input.success) return { ok: false, errors: input.error.issues.slice(0, 20).map(describeIssue) };

  let id = idCheck.data;
  if (id) {
    if (!(await updateLesson(user.id, id, input.data.lesson, input.data.ids))) {
      return { ok: false, errors: ["Không tìm thấy bài học này."] };
    }
  } else {
    id = await createLesson(user.id, input.data.lesson);
  }
  await deleteDraft(user.id, idCheck.data);
  redirect(`/lessons/${id}`);
}

/** Autosave (debounced on the client). */
export async function saveDraftAction(lessonId: string | null, data: unknown): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const idCheck = lessonIdSchema.safeParse(lessonId);
  if (!idCheck.success || tooBig(data)) return { ok: false };
  const draft = editorLessonSchema.safeParse(data);
  if (!draft.success) return { ok: false };
  return { ok: await saveDraft(user.id, idCheck.data, draft.data) };
}

export async function discardDraftAction(lessonId: string | null): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const idCheck = lessonIdSchema.safeParse(lessonId);
  if (!idCheck.success) return { ok: false };
  await deleteDraft(user.id, idCheck.data);
  return { ok: true };
}
