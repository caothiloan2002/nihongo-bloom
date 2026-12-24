import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(unixepoch() * 1000)`;
const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(now)
    .$onUpdate(() => new Date()),
};

/* ============ Better Auth core tables ============ */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  /** Sign-in name (Better Auth username plugin), lowercase. Accounts are created by admins. */
  username: text("username").unique(),
  displayUsername: text("display_username"),
  /** App fields, not managed by Better Auth. */
  role: text("role", { enum: ["admin", "member"] }).notNull().default("member"),
  /** Sign-in is refused until this time (set by an admin). */
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
  /** Unused, replaced by lockedUntil. Kept so the version still live while a deploy migrates keeps working. */
  disabled: integer("disabled", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  ...timestamps,
});

/** Better Auth rate limiting, stored in the DB because serverless memory is not shared. */
export const rateLimit = sqliteTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});

/* ============ App tables ============ */

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const lessonRef = () =>
  text("lesson_id")
    .notNull()
    .references(() => lessons.id, { onDelete: "cascade" });
const userRef = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

export const lessons = sqliteTable(
  "lessons",
  {
    id: id(),
    userId: userRef(),
    no: integer("no").notNull(),
    title: text("title").notNull(),
    titleJa: text("title_ja").notNull().default(""),
    level: text("level", { enum: ["N5", "N4", "N3", "N2", "N1"] }).notNull().default("N3"),
    topic: text("topic").notNull().default(""),
    source: text("source").notNull().default(""),

    ...timestamps,
  },
  (t) => [index("lessons_user_idx").on(t.userId, t.no)],
);

/** Accounts (user_id) an admin shared a lesson with. They study it with their own progress but cannot edit it. */
export const lessonShares = sqliteTable(
  "lesson_shares",
  { userId: userRef(), lessonId: lessonRef() },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

export const vocab = sqliteTable(
  "vocab",
  {
    id: id(),
    lessonId: lessonRef(),
    pos: integer("pos").notNull(),
    w: text("w").notNull(),
    r: text("r").notNull().default(""),
    partOfSpeech: text("part_of_speech").notNull().default(""),
    m: text("m").notNull(),
    hv: text("hv").notNull().default(""),
    lvl: text("lvl").notNull().default(""),
    ex: text("ex").notNull().default(""),
    exv: text("exv").notNull().default(""),
    distractorsReading: json<string[]>("distractors_reading").notNull().default([]),
    distractorsKanji: json<string[]>("distractors_kanji").notNull().default([]),
  },
  (t) => [index("vocab_lesson_idx").on(t.lessonId, t.pos)],
);

export const grammar = sqliteTable(
  "grammar",
  {
    id: id(),
    lessonId: lessonRef(),
    pos: integer("pos").notNull(),
    p: text("p").notNull(),
    f: text("f").notNull().default(""),
    m: text("m").notNull().default(""),
    n: text("n").notNull().default(""),
    ex: text("ex").notNull().default(""),
    exv: text("exv").notNull().default(""),
    cf: text("cf").notNull().default(""),
  },
  (t) => [index("grammar_lesson_idx").on(t.lessonId, t.pos)],
);

export const grammarQuiz = sqliteTable(
  "grammar_quiz",
  {
    id: id(),
    lessonId: lessonRef(),
    pos: integer("pos").notNull(),
    ctx: text("ctx").notNull().default(""),
    q: text("q").notNull(),
    options: json<string[]>("options").notNull(),
    answer: integer("answer").notNull(),
    explain: text("explain").notNull().default(""),
  },
  (t) => [index("grammar_quiz_lesson_idx").on(t.lessonId, t.pos)],
);

export const translations = sqliteTable(
  "translations",
  {
    id: id(),
    lessonId: lessonRef(),
    pos: integer("pos").notNull(),
    vi: text("vi").notNull(),
    ja: text("ja").notNull(),
    keys: json<{ k: string; d: string }[]>("keys").notNull().default([]),
  },
  (t) => [index("translations_lesson_idx").on(t.lessonId, t.pos)],
);

export const lessonProgress = sqliteTable(
  "lesson_progress",
  {
    userId: userRef(),
    lessonId: lessonRef(),
    status: text("status", { enum: ["new", "doing", "done"] }).notNull().default("new"),
    kanjiBest: integer("kanji_best"),
    grammarBest: integer("grammar_best"),
    lastTab: text("last_tab"),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

export const vocabProgress = sqliteTable(
  "vocab_progress",
  {
    userId: userRef(),
    vocabId: text("vocab_id")
      .notNull()
      .references(() => vocab.id, { onDelete: "cascade" }),
    state: text("state", { enum: ["known", "review"] }).notNull(),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.vocabId] })],
);

export const translationProgress = sqliteTable(
  "translation_progress",
  {
    userId: userRef(),
    translationId: text("translation_id")
      .notNull()
      .references(() => translations.id, { onDelete: "cascade" }),
    answer: text("answer").notNull().default(""),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.userId, t.translationId] })],
);

export const lessonDrafts = sqliteTable(
  "lesson_drafts",
  {
    id: id(),
    userId: userRef(),
    /** Set when the draft edits an existing lesson. */
    lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
    data: json<unknown>("data").notNull(),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [index("lesson_drafts_user_idx").on(t.userId)],
);

/* ============ Listening lessons (docs/SRS-luyen-nghe.md) ============ */

const listeningRef = () =>
  text("lesson_id")
    .notNull()
    .references(() => listeningLessons.id, { onDelete: "cascade" });

export const listeningLessons = sqliteTable(
  "listening_lessons",
  {
    id: id(),
    userId: userRef(),
    no: integer("no").notNull(),
    title: text("title").notNull(),
    titleJa: text("title_ja").notNull().default(""),
    level: text("level", { enum: ["N5", "N4", "N3", "N2", "N1"] }).notNull().default("N3"),
    source: text("source").notNull().default(""),
    /** YouTube video. Only the id is stored: the app never downloads audio. */
    videoId: text("video_id").notNull(),
    durationMs: integer("duration_ms").notNull(),
    ...timestamps,
  },
  (t) => [index("listening_lessons_user_idx").on(t.userId, t.no)],
);

export const listeningSentences = sqliteTable(
  "listening_sentences",
  {
    id: id(),
    lessonId: listeningRef(),
    pos: integer("pos").notNull(),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    /** With furigana: 漢字{かんじ}. */
    script: text("script").notNull(),
    /** Rhythm and intonation notes. */
    cuesVi: text("cues_vi").notNull().default(""),
    pauseFactor: real("pause_factor").notNull().default(1.2),
  },
  (t) => [index("listening_sentences_lesson_idx").on(t.lessonId, t.pos)],
);

/** A row means the user has heard the sentence to its end at least once. */
export const listeningSentenceProgress = sqliteTable(
  "listening_sentence_progress",
  {
    userId: userRef(),
    sentenceId: text("sentence_id")
      .notNull()
      .references(() => listeningSentences.id, { onDelete: "cascade" }),
    practisedAt: integer("practised_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sentenceId] })],
);

export const listeningDrafts = sqliteTable(
  "listening_drafts",
  {
    id: id(),
    userId: userRef(),
    /** Set when the draft edits an existing listening lesson. */
    lessonId: text("lesson_id").references(() => listeningLessons.id, { onDelete: "cascade" }),
    data: json<unknown>("data").notNull(),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [index("listening_drafts_user_idx").on(t.userId)],
);
