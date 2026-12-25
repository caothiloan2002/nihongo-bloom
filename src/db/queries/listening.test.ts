import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, expect, it, vi } from "vitest";
import { listeningLessonSchema } from "@/lib/listening-schema";

vi.mock("server-only", () => ({}));

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", `file:${join(mkdtempSync(join(tmpdir(), "nihongo-")), "test.db").replaceAll("\\", "/")}`);
  const { db } = await import("../client");
  await migrate(db, { migrationsFolder: "drizzle" });
}, 30_000);

const input = (title: string) =>
  listeningLessonSchema.parse({
    title,
    videoId: "9mgQjDRKg9w",
    durationMs: 60_000,
    sentences: [
      { startMs: 0, endMs: 5000, script: "あ" },
      { startMs: 5000, endMs: 9000, script: "い" },
    ],
  });

it("shows every listening lesson to every account, with separate progress, and only its author can change it", async () => {
  const { createAccount } = await import("./accounts");
  const q = await import("./listening");
  const author = await createAccount({ username: "author", name: "Tác giả", password: "password-1", role: "member" });
  const member = await createAccount({ username: "member", name: "M", password: "password-1", role: "member" });
  const id = await q.createListening(author, input("một"));

  expect(await q.listListening(member)).toMatchObject([{ id, no: 1, mine: false, author: "Tác giả", sentences: 2, practised: 0 }]);
  expect(await q.listListening(author)).toMatchObject([{ id, mine: true }]);
  const seen = (await q.getListening(member, id))!;
  expect(seen).toMatchObject({ mine: false, title: "một" });

  expect(await q.markSentencePractised(member, id, seen.sentences[0].id)).toBe(true);
  expect(await q.markSentencePractised(member, "other", seen.sentences[0].id)).toBe(false);
  expect((await q.listListening(member))[0].practised).toBe(1);
  expect((await q.listListening(author))[0].practised).toBe(0);

  expect(await q.updateListening(member, id, input("đổi"))).toBe(false);
  expect(await q.deleteListening(member, id)).toBe(false);
  const draft = { no: "", title: "x", titleJa: "", level: "N3" as const, source: "", link: "", durationMs: 0, sentences: [] };
  expect(await q.saveListeningDraft(member, id, draft)).toBe(false);
  expect((await q.getListening(author, id))?.title).toBe("một");

  // One common numbering, so a second author does not start again at 1.
  const second = await q.createListening(member, input("hai"));
  expect((await q.listListening(author)).map((l) => [l.no, l.mine])).toEqual([[1, true], [2, false]]);

  expect(await q.deleteListening(author, id)).toBe(true);
  expect(await q.getListening(member, id)).toBeNull();
  expect((await q.listListening(member)).map((l) => l.id)).toEqual([second]);
}, 30_000);
