import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../client";
import { lessonProgress, lessons, translationProgress, translations, vocab, vocabProgress } from "../schema";
import { visibleTo, type LessonStatus } from "./lessons";

/** True if the user owns the lesson or it is shared with them. Every progress write checks this first. */
async function canStudy(userId: string, lessonId: string) {
  const [row] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), visibleTo(userId)))
    .limit(1);
  return Boolean(row);
}

/** Upserts the lesson_progress row; any activity moves a "new" lesson to "doing". */
async function touch(
  userId: string,
  lessonId: string,
  set: Partial<{ status: LessonStatus; kanjiBest: number; grammarBest: number }> = {},
) {
  const status = set.status ?? "doing";
  await db
    .insert(lessonProgress)
    .values({ userId, lessonId, status, ...set })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: {
        ...set,
        // Explicit status wins; otherwise only promote new -> doing.
        status: set.status ?? sql`case when ${lessonProgress.status} = 'new' then 'doing' else ${lessonProgress.status} end`,
        updatedAt: new Date(),
      },
    });
}

export async function setLessonStatus(userId: string, lessonId: string, status: LessonStatus) {
  if (!(await canStudy(userId, lessonId))) return false;
  await touch(userId, lessonId, { status });
  return true;
}

/** Marks a word known / to review, or clears the mark (state = null). */
export async function setVocabState(
  userId: string,
  lessonId: string,
  vocabId: string,
  state: "known" | "review" | null,
) {
  if (!(await canStudy(userId, lessonId))) return false;
  const [word] = await db
    .select({ id: vocab.id })
    .from(vocab)
    .where(and(eq(vocab.id, vocabId), eq(vocab.lessonId, lessonId)))
    .limit(1);
  if (!word) return false;

  if (state === null) {
    await db.delete(vocabProgress).where(and(eq(vocabProgress.userId, userId), eq(vocabProgress.vocabId, vocabId)));
  } else {
    await db
      .insert(vocabProgress)
      .values({ userId, vocabId, state })
      .onConflictDoUpdate({
        target: [vocabProgress.userId, vocabProgress.vocabId],
        set: { state, updatedAt: new Date() },
      });
  }
  await touch(userId, lessonId);
  return true;
}

/** Records a quiz result, keeping the best score. */
export async function recordQuizScore(userId: string, lessonId: string, kind: "kanji" | "grammar", pct: number) {
  if (!(await canStudy(userId, lessonId))) return false;
  const col = kind === "kanji" ? lessonProgress.kanjiBest : lessonProgress.grammarBest;
  const key = kind === "kanji" ? "kanjiBest" : "grammarBest";
  await db
    .insert(lessonProgress)
    .values({ userId, lessonId, status: "doing", [key]: pct })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: {
        [key]: sql`max(coalesce(${col}, 0), ${pct})`,
        status: sql`case when ${lessonProgress.status} = 'new' then 'doing' else ${lessonProgress.status} end`,
        updatedAt: new Date(),
      },
    });
  return true;
}

/** Saves the user's translation attempt and marks the sentence as checked. */
export async function saveTranslation(userId: string, lessonId: string, translationId: string, answer: string) {
  if (!(await canStudy(userId, lessonId))) return false;
  const [row] = await db
    .select({ id: translations.id })
    .from(translations)
    .where(and(eq(translations.id, translationId), eq(translations.lessonId, lessonId)))
    .limit(1);
  if (!row) return false;
  await db
    .insert(translationProgress)
    .values({ userId, translationId, answer })
    .onConflictDoUpdate({
      target: [translationProgress.userId, translationProgress.translationId],
      set: { answer, checkedAt: new Date() },
    });
  await touch(userId, lessonId);
  return true;
}
