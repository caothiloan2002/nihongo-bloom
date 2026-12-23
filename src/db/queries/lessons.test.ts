import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", `file:${join(mkdtempSync(join(tmpdir(), "nihongo-")), "test.db").replaceAll("\\", "/")}`);
  const { db } = await import("../client");
  await migrate(db, { migrationsFolder: "drizzle" });
});

it("shares a lesson read-only with the chosen account only, with separate progress", async () => {
  const { createAccount, setRole } = await import("./accounts");
  const { deleteLesson, getLesson, listLessons, setLessonShare, updateLesson } = await import("./lessons");
  const { recordQuizScore, saveTranslation, setLessonStatus, setVocabState } = await import("./progress");
  const owner = await createAccount({ username: "owner", name: "O", password: "password-1", role: "admin" });
  const member = await createAccount({ username: "member", name: "M", password: "password-1", role: "member" });
  const other = await createAccount({ username: "other", name: "X", password: "password-1", role: "member" });
  const id = (await listLessons(owner))[0].id;
  const visible = async () => (await listLessons(member)).some((l) => l.id === id);

  // Private until its owner shares it.
  expect(await visible()).toBe(false);
  expect(await getLesson(member, id)).toBeNull();
  expect(await setLessonStatus(member, id, "done")).toBe(false);
  expect(await setLessonShare(member, id, "other", true)).toBe("no_lesson");
  expect(await setLessonShare(owner, id, "nobody", true)).toBe("no_user");
  expect(await setLessonShare(owner, id, "owner", true)).toBe("self");

  for (let i = 0; i < 2; i++) expect(await setLessonShare(owner, id, "member", true)).toBe("ok");
  expect(await getLesson(other, id)).toBeNull();
  expect((await listLessons(other)).some((l) => l.id === id)).toBe(false);
  expect(await visible()).toBe(true);
  expect(await setLessonStatus(member, id, "done")).toBe(true);
  const status = async (u: string) => (await listLessons(u)).find((l) => l.id === id)?.status ?? "new";
  expect([await status(member), await status(owner)]).toEqual(["done", "new"]);

  // Still only the owner can change it.
  expect(await getLesson(member, id)).toMatchObject({ mine: false, sharedWith: [] });
  expect(await updateLesson(member, id, { title: "x", vocab: [{ w: "x", m: "x" }] }, { vocab: [], grammar: [], gquiz: [], trans: [] })).toBe(false);
  expect(await deleteLesson(member, id)).toBe(false);

  // The owner sees how far each person has got, without mixing in the owner's own progress.
  const full = (await getLesson(owner, id))!;
  await setVocabState(member, id, full.vocab[0].id, "known");
  await setVocabState(member, id, full.vocab[1].id, "review");
  await setVocabState(owner, id, full.vocab[2].id, "known");
  await saveTranslation(member, id, full.trans[0].id, "x");
  await recordQuizScore(member, id, "kanji", 75);
  expect((await getLesson(owner, id))?.sharedWith).toMatchObject([
    { username: "member", name: "M", status: "done", known: 1, review: 1, translated: 1, kanjiBest: 75, grammarBest: null },
  ]);
  await setLessonShare(owner, id, "other", true);
  expect((await getLesson(owner, id))?.sharedWith[1]).toMatchObject({ username: "other", status: "new", known: 0, studiedAt: null });

  await setLessonShare(owner, id, "member", false);
  expect(await visible()).toBe(false);
  await setLessonShare(owner, id, "member", true);
  expect(await status(member)).toBe("done"); // progress survives un-sharing

  await setRole(owner, "member");
  expect(await visible()).toBe(false);
  expect(await getLesson(owner, id)).toMatchObject({ mine: true, sharedWith: [] });
}, 30_000);
