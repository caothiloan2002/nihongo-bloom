import "server-only";
import { and, asc, desc, eq, max } from "drizzle-orm";
import { lessonInputSchema, type Lesson, type LessonInput } from "@/lib/lesson-schema";
import { db } from "../client";
import {
  grammar,
  grammarQuiz,
  lessonProgress,
  lessons,
  translationProgress,
  translations,
  vocab,
  vocabProgress,
} from "../schema";
import sampleLesson1 from "../../../scripts/seed-data/lesson-01.json";
import sampleLesson2 from "../../../scripts/seed-data/lesson-02.json";

/** Lessons in the sidebar, with the user's status for each. */
export async function listLessons(userId: string) {
  return db
    .select({
      id: lessons.id,
      no: lessons.no,
      title: lessons.title,
      titleJa: lessons.titleJa,
      level: lessons.level,
      topic: lessons.topic,
      status: lessonProgress.status,
    })
    .from(lessons)
    .leftJoin(
      lessonProgress,
      and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, userId)),
    )
    .where(eq(lessons.userId, userId))
    .orderBy(asc(lessons.no), asc(lessons.createdAt));
}

/** Inserts a validated lesson and all its parts atomically. Returns the new lesson id. */
export async function createLesson(userId: string, input: LessonInput): Promise<string> {
  const lesson: Lesson = lessonInputSchema.parse(input);
  const lessonId = crypto.randomUUID();

  let no = lesson.no;
  if (no == null) {
    const [row] = await db
      .select({ last: max(lessons.no) })
      .from(lessons)
      .where(eq(lessons.userId, userId));
    no = (row?.last ?? 0) + 1;
  }

  const queries = [
    db.insert(lessons).values({
      id: lessonId,
      userId,
      no,
      title: lesson.title,
      titleJa: lesson.titleJa,
      level: lesson.level,
      topic: lesson.topic,
      source: lesson.source,
    }),
    db.insert(vocab).values(
      lesson.vocab.map((v, i) => ({
        lessonId,
        pos: i,
        w: v.w,
        r: v.r,
        partOfSpeech: v.pos,
        m: v.m,
        hv: v.hv,
        lvl: v.lvl,
        ex: v.ex,
        exv: v.exv,
        distractorsReading: v.dr,
        distractorsKanji: v.dk,
      })),
    ),
    ...(lesson.grammar.length
      ? [db.insert(grammar).values(lesson.grammar.map((g, i) => ({ lessonId, pos: i, ...g })))]
      : []),
    ...(lesson.gquiz.length
      ? [
          db.insert(grammarQuiz).values(
            lesson.gquiz.map((q, i) => ({
              lessonId,
              pos: i,
              ctx: q.ctx,
              q: q.q,
              options: q.o,
              answer: q.a,
              explain: q.ex,
            })),
          ),
        ]
      : []),
    ...(lesson.trans.length
      ? [db.insert(translations).values(lesson.trans.map((t, i) => ({ lessonId, pos: i, ...t })))]
      : []),
  ] as const;

  await db.batch(queries);
  return lessonId;
}

/** Gives a brand-new user the two built-in sample lessons from the original prototype. */
export async function seedSampleLessons(userId: string): Promise<string[]> {
  const ids: string[] = [];
  for (const sample of [sampleLesson1, sampleLesson2]) ids.push(await createLesson(userId, sample as LessonInput));
  return ids;
}

export type LessonStatus = "new" | "doing" | "done";

/** A lesson with all its parts and the user's progress, or null if it is not theirs. */
export async function getLesson(userId: string, lessonId: string) {
  const [lesson] = await db
    .select()
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId)))
    .limit(1);
  if (!lesson) return null;

  const [v, g, q, t, lp, vp, tp] = await db.batch([
    db.select().from(vocab).where(eq(vocab.lessonId, lessonId)).orderBy(asc(vocab.pos)),
    db.select().from(grammar).where(eq(grammar.lessonId, lessonId)).orderBy(asc(grammar.pos)),
    db.select().from(grammarQuiz).where(eq(grammarQuiz.lessonId, lessonId)).orderBy(asc(grammarQuiz.pos)),
    db.select().from(translations).where(eq(translations.lessonId, lessonId)).orderBy(asc(translations.pos)),
    db
      .select()
      .from(lessonProgress)
      .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId))),
    db
      .select({ vocabId: vocabProgress.vocabId, state: vocabProgress.state })
      .from(vocabProgress)
      .innerJoin(vocab, eq(vocab.id, vocabProgress.vocabId))
      .where(and(eq(vocabProgress.userId, userId), eq(vocab.lessonId, lessonId))),
    db
      .select({ translationId: translationProgress.translationId, answer: translationProgress.answer })
      .from(translationProgress)
      .innerJoin(translations, eq(translations.id, translationProgress.translationId))
      .where(and(eq(translationProgress.userId, userId), eq(translations.lessonId, lessonId))),
  ]);

  const progress = lp[0];
  return {
    id: lesson.id,
    no: lesson.no,
    title: lesson.title,
    titleJa: lesson.titleJa,
    level: lesson.level,
    topic: lesson.topic,
    source: lesson.source,
    vocab: v.map((x) => ({
      id: x.id,
      w: x.w,
      r: x.r,
      pos: x.partOfSpeech,
      m: x.m,
      hv: x.hv,
      lvl: x.lvl,
      ex: x.ex,
      exv: x.exv,
      dr: x.distractorsReading,
      dk: x.distractorsKanji,
    })),
    grammar: g.map((x) => ({ id: x.id, p: x.p, f: x.f, m: x.m, n: x.n, ex: x.ex, exv: x.exv, cf: x.cf })),
    gquiz: q.map((x) => ({ id: x.id, ctx: x.ctx, q: x.q, o: x.options, a: x.answer, ex: x.explain })),
    trans: t.map((x) => ({ id: x.id, vi: x.vi, ja: x.ja, keys: x.keys })),
    progress: {
      status: (progress?.status ?? "new") as LessonStatus,
      kanjiBest: progress?.kanjiBest ?? null,
      grammarBest: progress?.grammarBest ?? null,
      vocab: Object.fromEntries(vp.map((x) => [x.vocabId, x.state])) as Record<string, "known" | "review">,
      translations: Object.fromEntries(tp.map((x) => [x.translationId, x.answer])) as Record<string, string>,
    },
  };
}

export type FullLesson = NonNullable<Awaited<ReturnType<typeof getLesson>>>;

/** The lesson the user touched most recently, else their first lesson. */
export async function latestLessonId(userId: string): Promise<string | null> {
  const [recent] = await db
    .select({ id: lessonProgress.lessonId })
    .from(lessonProgress)
    .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
    .where(and(eq(lessonProgress.userId, userId), eq(lessons.userId, userId)))
    .orderBy(desc(lessonProgress.updatedAt))
    .limit(1);
  if (recent) return recent.id;
  const [first] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(eq(lessons.userId, userId))
    .orderBy(asc(lessons.no), asc(lessons.createdAt))
    .limit(1);
  return first?.id ?? null;
}

/** Deletes a lesson the user owns (parts and progress cascade). Returns false if not found. */
export async function deleteLesson(userId: string, lessonId: string): Promise<boolean> {
  const deleted = await db
    .delete(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId)))
    .returning({ id: lessons.id });
  return deleted.length > 0;
}
