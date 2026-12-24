import "server-only";
import { and, asc, count, desc, eq, inArray, max, or, sql } from "drizzle-orm";
import { lessonInputSchema, type Lesson, type LessonInput } from "@/lib/lesson-schema";
import { db } from "../client";
import {
  grammar,
  grammarQuiz,
  lessonProgress,
  lessons,
  lessonShares,
  translationProgress,
  translations,
  user,
  vocab,
  vocabProgress,
} from "../schema";
import sampleLesson1 from "../../../scripts/seed-data/lesson-01.json";
import sampleLesson2 from "../../../scripts/seed-data/lesson-02.json";

/** Lessons the user may study: their own plus the ones shared with them. Editing still needs ownership. */
export const visibleTo = (userId: string) =>
  or(
    eq(lessons.userId, userId),
    inArray(lessons.id, db.select({ id: lessonShares.lessonId }).from(lessonShares).where(eq(lessonShares.userId, userId))),
  );

/** Lessons in the sidebar, with the user's status and number of known words for each. */
export async function listLessons(userId: string) {
  const words = db
    .select({ lessonId: vocab.lessonId, total: count(vocab.id).as("total"), known: count(vocabProgress.vocabId).as("known") })
    .from(vocab)
    .innerJoin(lessons, eq(lessons.id, vocab.lessonId))
    .leftJoin(
      vocabProgress,
      and(eq(vocabProgress.vocabId, vocab.id), eq(vocabProgress.userId, userId), eq(vocabProgress.state, "known")),
    )
    .where(visibleTo(userId))
    .groupBy(vocab.lessonId)
    .as("words");
  return db
    .select({
      id: lessons.id,
      no: lessons.no,
      title: lessons.title,
      titleJa: lessons.titleJa,
      level: lessons.level,
      topic: lessons.topic,
      status: lessonProgress.status,
      words: words.total,
      known: words.known,
    })
    .from(lessons)
    .leftJoin(words, eq(words.lessonId, lessons.id))
    .leftJoin(
      lessonProgress,
      and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, userId)),
    )
    .where(visibleTo(userId))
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
      .where(visibleTo(userId));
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

export type RowIds = { vocab: (string | null)[]; grammar: (string | null)[]; gquiz: (string | null)[]; trans: (string | null)[] };

/** Matches submitted row ids to a lesson's rows. Only ids that really are its rows are trusted; anything else becomes a new row. */
export function keepRowIds(existing: { id: string }[], given: (string | null)[], count: number) {
  const known = new Set(existing.map((r) => r.id));
  const used = new Set<string>();
  const rows = Array.from({ length: count }, (_, i) => {
    const id = given[i];
    if (id && known.has(id) && !used.has(id)) {
      used.add(id);
      return { id, isNew: false };
    }
    return { id: crypto.randomUUID(), isNew: true };
  });
  return { rows, removed: [...known].filter((id) => !used.has(id)) };
}

/**
 * Replaces a lesson's content. Rows whose id (from `ids`, same order as the lesson's arrays)
 * already belongs to this lesson are updated in place, so the user's progress on them is kept;
 * other rows get fresh ids; rows no longer present are deleted (their progress cascades).
 * Returns false if the lesson is not the user's.
 */
export async function updateLesson(userId: string, lessonId: string, input: LessonInput, ids: RowIds): Promise<boolean> {
  const lesson: Lesson = lessonInputSchema.parse(input);
  const [owned] = await db
    .select({ no: lessons.no })
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId)))
    .limit(1);
  if (!owned) return false;

  const [ev, eg, eq_, et] = await db.batch([
    db.select({ id: vocab.id }).from(vocab).where(eq(vocab.lessonId, lessonId)),
    db.select({ id: grammar.id }).from(grammar).where(eq(grammar.lessonId, lessonId)),
    db.select({ id: grammarQuiz.id }).from(grammarQuiz).where(eq(grammarQuiz.lessonId, lessonId)),
    db.select({ id: translations.id }).from(translations).where(eq(translations.lessonId, lessonId)),
  ]);

  const rv = keepRowIds(ev, ids.vocab, lesson.vocab.length);
  const rg = keepRowIds(eg, ids.grammar, lesson.grammar.length);
  const rq = keepRowIds(eq_, ids.gquiz, lesson.gquiz.length);
  const rt = keepRowIds(et, ids.trans, lesson.trans.length);

  const queries = [
    db
      .update(lessons)
      .set({
        no: lesson.no ?? owned.no,
        title: lesson.title,
        titleJa: lesson.titleJa,
        level: lesson.level,
        topic: lesson.topic,
        source: lesson.source,
        updatedAt: new Date(),
      })
      .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId))),
    ...(rv.removed.length ? [db.delete(vocab).where(and(eq(vocab.lessonId, lessonId), inArray(vocab.id, rv.removed)))] : []),
    ...(rg.removed.length ? [db.delete(grammar).where(and(eq(grammar.lessonId, lessonId), inArray(grammar.id, rg.removed)))] : []),
    ...(rq.removed.length
      ? [db.delete(grammarQuiz).where(and(eq(grammarQuiz.lessonId, lessonId), inArray(grammarQuiz.id, rq.removed)))]
      : []),
    ...(rt.removed.length
      ? [db.delete(translations).where(and(eq(translations.lessonId, lessonId), inArray(translations.id, rt.removed)))]
      : []),
    ...lesson.vocab.map((v, i) => {
      const values = {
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
      };
      const { id, isNew } = rv.rows[i];
      return isNew
        ? db.insert(vocab).values({ id, lessonId, ...values })
        : db.update(vocab).set(values).where(and(eq(vocab.id, id), eq(vocab.lessonId, lessonId)));
    }),
    ...lesson.grammar.map((g, i) => {
      const { id, isNew } = rg.rows[i];
      return isNew
        ? db.insert(grammar).values({ id, lessonId, pos: i, ...g })
        : db.update(grammar).set({ pos: i, ...g }).where(and(eq(grammar.id, id), eq(grammar.lessonId, lessonId)));
    }),
    ...lesson.gquiz.map((q, i) => {
      const values = { pos: i, ctx: q.ctx, q: q.q, options: q.o, answer: q.a, explain: q.ex };
      const { id, isNew } = rq.rows[i];
      return isNew
        ? db.insert(grammarQuiz).values({ id, lessonId, ...values })
        : db.update(grammarQuiz).set(values).where(and(eq(grammarQuiz.id, id), eq(grammarQuiz.lessonId, lessonId)));
    }),
    ...lesson.trans.map((t, i) => {
      const { id, isNew } = rt.rows[i];
      return isNew
        ? db.insert(translations).values({ id, lessonId, pos: i, ...t })
        : db.update(translations).set({ pos: i, ...t }).where(and(eq(translations.id, id), eq(translations.lessonId, lessonId)));
    }),
  ];

  await db.batch(queries as [(typeof queries)[number], ...(typeof queries)[number][]]);
  return true;
}

/** Gives a brand-new user the two built-in sample lessons from the original prototype. */
export async function seedSampleLessons(userId: string): Promise<string[]> {
  const ids: string[] = [];
  for (const sample of [sampleLesson1, sampleLesson2]) ids.push(await createLesson(userId, sample as LessonInput));
  return ids;
}

export type LessonStatus = "new" | "doing" | "done";

/** A lesson with all its parts and the user's own progress, or null if they may not see it. */
export async function getLesson(userId: string, lessonId: string) {
  const [lesson] = await db
    .select()
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), visibleTo(userId)))
    .limit(1);
  if (!lesson) return null;

  // Per-person totals for this lesson, shown to its owner next to each person it is shared with.
  const words = db
    .select({
      userId: vocabProgress.userId,
      known: sql<number>`sum(${vocabProgress.state} = 'known')`.as("known"),
      review: sql<number>`sum(${vocabProgress.state} = 'review')`.as("review"),
    })
    .from(vocabProgress)
    .innerJoin(vocab, eq(vocab.id, vocabProgress.vocabId))
    .where(eq(vocab.lessonId, lessonId))
    .groupBy(vocabProgress.userId)
    .as("words");
  const checked = db
    .select({ userId: translationProgress.userId, translated: count(translations.id).as("translated") })
    .from(translationProgress)
    .innerJoin(translations, eq(translations.id, translationProgress.translationId))
    .where(eq(translations.lessonId, lessonId))
    .groupBy(translationProgress.userId)
    .as("checked");

  const [v, g, q, t, lp, vp, tp, shares] = await db.batch([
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
    db
      .select({
        username: user.username,
        name: user.name,
        status: lessonProgress.status,
        kanjiBest: lessonProgress.kanjiBest,
        grammarBest: lessonProgress.grammarBest,
        studiedAt: lessonProgress.updatedAt,
        known: words.known,
        review: words.review,
        translated: checked.translated,
      })
      .from(lessonShares)
      .innerJoin(user, eq(user.id, lessonShares.userId))
      .leftJoin(
        lessonProgress,
        and(eq(lessonProgress.userId, lessonShares.userId), eq(lessonProgress.lessonId, lessonShares.lessonId)),
      )
      .leftJoin(words, eq(words.userId, lessonShares.userId))
      .leftJoin(checked, eq(checked.userId, lessonShares.userId))
      .where(eq(lessonShares.lessonId, lessonId))
      .orderBy(asc(user.username)),
  ]);

  const progress = lp[0];
  const mine = lesson.userId === userId;
  return {
    id: lesson.id,
    no: lesson.no,
    title: lesson.title,
    titleJa: lesson.titleJa,
    level: lesson.level,
    topic: lesson.topic,
    source: lesson.source,
    /** Owned by this user: may edit and delete it. */
    mine,
    /** People it is shared with and how far each has got; only the owner gets to see this. */
    sharedWith: mine
      ? shares.map((s) => ({
          ...s,
          username: s.username ?? "",
          status: s.status ?? ("new" as LessonStatus),
          known: s.known ?? 0,
          review: s.review ?? 0,
          translated: s.translated ?? 0,
        }))
      : [],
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
    .where(and(eq(lessonProgress.userId, userId), visibleTo(userId)))
    .orderBy(desc(lessonProgress.updatedAt))
    .limit(1);
  if (recent) return recent.id;
  const [first] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(visibleTo(userId))
    .orderBy(asc(lessons.no), asc(lessons.createdAt))
    .limit(1);
  return first?.id ?? null;
}

/**
 * Shares one of the owner's own lessons with an account, or stops sharing it (the other person's
 * progress is kept). `username` must be normalized. Callers check that the owner is an admin.
 */
export async function setLessonShare(ownerId: string, lessonId: string, username: string, shared: boolean) {
  const [[lesson], [target]] = await db.batch([
    db
      .select({ id: lessons.id })
      .from(lessons)
      .where(and(eq(lessons.id, lessonId), eq(lessons.userId, ownerId))),
    db.select({ id: user.id }).from(user).where(eq(user.username, username)),
  ]);
  if (!lesson) return "no_lesson";
  if (!target) return "no_user";
  if (target.id === ownerId) return "self";
  if (shared) await db.insert(lessonShares).values({ userId: target.id, lessonId }).onConflictDoNothing();
  else await db.delete(lessonShares).where(and(eq(lessonShares.userId, target.id), eq(lessonShares.lessonId, lessonId)));
  return "ok";
}

/** Deletes a lesson the user owns (parts and progress cascade). Returns false if not found. */
export async function deleteLesson(userId: string, lessonId: string): Promise<boolean> {
  const deleted = await db
    .delete(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId)))
    .returning({ id: lessons.id });
  return deleted.length > 0;
}
