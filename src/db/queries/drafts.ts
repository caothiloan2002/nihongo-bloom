import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { editorLessonSchema, type EditorLesson } from "@/lib/editor-model";
import { db } from "../client";
import { lessonDrafts, lessons } from "../schema";

/**
 * Autosaved editor state. One draft per user for "new lesson", and one per lesson being edited.
 * Drafts are read back through a Zod check, so a malformed row is ignored rather than trusted.
 */

const where = (userId: string, lessonId: string | null) =>
  and(eq(lessonDrafts.userId, userId), lessonId ? eq(lessonDrafts.lessonId, lessonId) : isNull(lessonDrafts.lessonId));

export async function getDraft(userId: string, lessonId: string | null) {
  const [row] = await db
    .select({ data: lessonDrafts.data, updatedAt: lessonDrafts.updatedAt })
    .from(lessonDrafts)
    .where(where(userId, lessonId))
    .orderBy(desc(lessonDrafts.updatedAt))
    .limit(1);
  if (!row) return null;
  const parsed = editorLessonSchema.safeParse(row.data);
  return parsed.success ? { data: parsed.data as EditorLesson, updatedAt: row.updatedAt } : null;
}

/** Saves the draft. Returns false when lessonId is given but is not one of the user's lessons. */
export async function saveDraft(userId: string, lessonId: string | null, data: EditorLesson): Promise<boolean> {
  if (lessonId) {
    const [own] = await db
      .select({ id: lessons.id })
      .from(lessons)
      .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId)))
      .limit(1);
    if (!own) return false;
  }
  const [existing] = await db.select({ id: lessonDrafts.id }).from(lessonDrafts).where(where(userId, lessonId)).limit(1);
  if (existing) {
    await db.update(lessonDrafts).set({ data, updatedAt: new Date() }).where(eq(lessonDrafts.id, existing.id));
  } else {
    await db.insert(lessonDrafts).values({ userId, lessonId, data });
  }
  return true;
}

export async function deleteDraft(userId: string, lessonId: string | null) {
  await db.delete(lessonDrafts).where(where(userId, lessonId));
}
