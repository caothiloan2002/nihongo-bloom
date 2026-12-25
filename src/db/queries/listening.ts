import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, max } from "drizzle-orm";
import { editorListeningSchema, type EditorListening, type Listening } from "@/lib/listening-schema";
import { db } from "../client";
import { listeningDrafts, listeningLessons, listeningSentenceProgress, listeningSentences, user } from "../schema";
import { keepRowIds } from "./lessons";

// Every account may study every listening lesson, each with its own progress. Changing one needs ownership: mine().
const mine = (userId: string, lessonId: string) => and(eq(listeningLessons.id, lessonId), eq(listeningLessons.userId, userId));

/** All listening lessons, with how many sentences they have practised in each. */
export async function listListening(userId: string) {
  const rows = await db
    .select({
      id: listeningLessons.id,
      no: listeningLessons.no,
      title: listeningLessons.title,
      titleJa: listeningLessons.titleJa,
      level: listeningLessons.level,
      durationMs: listeningLessons.durationMs,
      ownerId: listeningLessons.userId,
      author: user.name,
      sentences: count(listeningSentences.id),
      practised: count(listeningSentenceProgress.sentenceId),
    })
    .from(listeningLessons)
    .innerJoin(user, eq(user.id, listeningLessons.userId))
    .leftJoin(listeningSentences, eq(listeningSentences.lessonId, listeningLessons.id))
    .leftJoin(
      listeningSentenceProgress,
      and(eq(listeningSentenceProgress.sentenceId, listeningSentences.id), eq(listeningSentenceProgress.userId, userId)),
    )
    .groupBy(listeningLessons.id)
    .orderBy(asc(listeningLessons.no), asc(listeningLessons.createdAt));
  return rows.map(({ ownerId, ...r }) => ({ ...r, mine: ownerId === userId }));
}
export type ListeningRow = Awaited<ReturnType<typeof listListening>>[number];

/** A listening lesson with its sentences and the user's own progress, or null if there is no such lesson. */
export async function getListening(userId: string, lessonId: string) {
  const [[found], sentences] = await db.batch([
    db
      .select({ lesson: listeningLessons, author: user.name })
      .from(listeningLessons)
      .innerJoin(user, eq(user.id, listeningLessons.userId))
      .where(eq(listeningLessons.id, lessonId))
      .limit(1),
    db
      .select({
        id: listeningSentences.id,
        startMs: listeningSentences.startMs,
        endMs: listeningSentences.endMs,
        script: listeningSentences.script,
        cuesVi: listeningSentences.cuesVi,
        pauseFactor: listeningSentences.pauseFactor,
        practisedAt: listeningSentenceProgress.practisedAt,
      })
      .from(listeningSentences)
      .leftJoin(
        listeningSentenceProgress,
        and(eq(listeningSentenceProgress.sentenceId, listeningSentences.id), eq(listeningSentenceProgress.userId, userId)),
      )
      .where(eq(listeningSentences.lessonId, lessonId))
      .orderBy(asc(listeningSentences.pos)),
  ]);
  if (!found) return null;
  const { lesson, author } = found;
  return {
    id: lesson.id,
    /** Only its author may edit or delete it. */
    mine: lesson.userId === userId,
    author,
    no: lesson.no,
    title: lesson.title,
    titleJa: lesson.titleJa,
    level: lesson.level,
    source: lesson.source,
    videoId: lesson.videoId,
    durationMs: lesson.durationMs,
    sentences: sentences.map(({ practisedAt, ...s }) => ({ ...s, practised: practisedAt !== null })),
  };
}
export type FullListening = NonNullable<Awaited<ReturnType<typeof getListening>>>;

/** Inserts a validated lesson. Returns the new id. */
export async function createListening(userId: string, input: Listening): Promise<string> {
  const { sentences, no, ...lesson } = input;
  const id = crypto.randomUUID();
  let number = no;
  if (number == null) {
    // Numbered across all authors, as everyone sees one common list.
    const [row] = await db.select({ last: max(listeningLessons.no) }).from(listeningLessons);
    number = (row?.last ?? 0) + 1;
  }
  await db.batch([
    db.insert(listeningLessons).values({ id, userId, no: number, ...lesson }),
    db.insert(listeningSentences).values(sentences.map((s, pos) => ({ ...s, id: crypto.randomUUID(), lessonId: id, pos }))),
  ]);
  return id;
}

/** Replaces a lesson's content; sentences that were already there keep their id, and so their progress. False if it is not the user's. */
export async function updateListening(userId: string, lessonId: string, input: Listening): Promise<boolean> {
  const { sentences, no, ...lesson } = input;
  const [[owned], existing] = await db.batch([
    db.select({ no: listeningLessons.no }).from(listeningLessons).where(mine(userId, lessonId)).limit(1),
    db.select({ id: listeningSentences.id }).from(listeningSentences).where(eq(listeningSentences.lessonId, lessonId)),
  ]);
  if (!owned) return false;

  const { rows, removed } = keepRowIds(existing, sentences.map((s) => s.id), sentences.length);
  await db.batch([
    db.update(listeningLessons).set({ ...lesson, no: no ?? owned.no, updatedAt: new Date() }).where(mine(userId, lessonId)),
    db.delete(listeningSentences).where(and(eq(listeningSentences.lessonId, lessonId), inArray(listeningSentences.id, removed))),
    ...sentences.map((s, pos) => {
      const { id, isNew } = rows[pos];
      const values = { ...s, id, pos };
      return isNew
        ? db.insert(listeningSentences).values({ ...values, lessonId })
        : db.update(listeningSentences).set(values).where(and(eq(listeningSentences.id, id), eq(listeningSentences.lessonId, lessonId)));
    }),
  ]);
  return true;
}

export async function deleteListening(userId: string, lessonId: string): Promise<boolean> {
  const gone = await db.delete(listeningLessons).where(mine(userId, lessonId)).returning({ id: listeningLessons.id });
  return gone.length > 0;
}

/** Records that the user heard a sentence to its end. False when it is not a sentence of that lesson. */
export async function markSentencePractised(userId: string, lessonId: string, sentenceId: string): Promise<boolean> {
  const [ok] = await db
    .select({ id: listeningSentences.id })
    .from(listeningSentences)
    .where(and(eq(listeningSentences.id, sentenceId), eq(listeningSentences.lessonId, lessonId)))
    .limit(1);
  if (!ok) return false;
  await db.insert(listeningSentenceProgress).values({ userId, sentenceId }).onConflictDoNothing();
  return true;
}

/* ---------- Drafts: one per user for a new lesson, one per lesson being edited ---------- */

const draftOf = (userId: string, lessonId: string | null) =>
  and(eq(listeningDrafts.userId, userId), lessonId ? eq(listeningDrafts.lessonId, lessonId) : isNull(listeningDrafts.lessonId));

export async function getListeningDraft(userId: string, lessonId: string | null) {
  const [row] = await db
    .select({ data: listeningDrafts.data, updatedAt: listeningDrafts.updatedAt })
    .from(listeningDrafts)
    .where(draftOf(userId, lessonId))
    .orderBy(desc(listeningDrafts.updatedAt))
    .limit(1);
  const parsed = editorListeningSchema.safeParse(row?.data);
  return row && parsed.success ? { data: parsed.data, savedAt: row.updatedAt.toISOString() } : null;
}

/** False when lessonId is given but is not one of the user's lessons. */
export async function saveListeningDraft(userId: string, lessonId: string | null, data: EditorListening): Promise<boolean> {
  if (lessonId) {
    const [own] = await db.select({ id: listeningLessons.id }).from(listeningLessons).where(mine(userId, lessonId)).limit(1);
    if (!own) return false;
  }
  const updated = await db
    .update(listeningDrafts)
    .set({ data, updatedAt: new Date() })
    .where(draftOf(userId, lessonId))
    .returning({ id: listeningDrafts.id });
  if (!updated.length) await db.insert(listeningDrafts).values({ userId, lessonId, data });
  return true;
}

export async function deleteListeningDraft(userId: string, lessonId: string | null) {
  await db.delete(listeningDrafts).where(draftOf(userId, lessonId));
}
