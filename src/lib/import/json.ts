import type { z } from "zod";
import { lessonInputSchema, type Lesson } from "../lesson-schema";

/** Pasted / uploaded text larger than this is refused before parsing. */
export const MAX_IMPORT_BYTES = 1_000_000;

export type JsonImportResult = { ok: true; lessons: Lesson[] } | { ok: false; errors: string[] };

/**
 * Cuts the JSON out of an AI answer: drops ``` fences and any sentence before the first { or [
 * and after the last } or ].
 */
export function extractJson(text: string): string {
  const s = text.replace(/```(?:json)?/gi, "");
  const start = s.search(/[[{]/);
  const end = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  return start >= 0 && end > start ? s.slice(start, end + 1) : s.trim();
}

/** "vocab[3].m" from a Zod path. */
export function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((p, i) => (typeof p === "number" ? `[${p}]` : `${i ? "." : ""}${String(p)}`))
    .join("");
}

/** One readable Vietnamese line per Zod issue, e.g. `vocab[3] thiếu "m"`. */
export function describeIssue(issue: z.core.$ZodIssue): string {
  const key = issue.path.at(-1);
  const parent = formatPath(issue.path.slice(0, -1));
  const where = (s: string) => (parent ? `${parent} ${s}` : s[0].toUpperCase() + s.slice(1));
  if (issue.code === "invalid_type" && typeof key === "string") {
    if (/received undefined/.test(issue.message)) return where(`thiếu "${key}"`);
    return where(`"${key}" sai kiểu (cần ${issue.expected === "array" ? "mảng" : issue.expected})`);
  }
  if (issue.code === "too_small" && issue.origin === "array" && typeof key === "string") {
    return where(`"${key}" cần ít nhất ${String(issue.minimum)} phần tử`);
  }
  // Our schema's own messages (e.g. "Thiếu nghĩa (m)") already name the field.
  const isDefault = /^(Invalid|Too (small|big)|Expected|Unrecognized)/.test(issue.message);
  if (!isDefault) return parent ? `${parent}: ${issue.message}` : issue.message;
  const path = formatPath(issue.path);
  return path ? `${path}: ${issue.message}` : issue.message;
}

/**
 * Parses one lesson or an array of lessons in the prototype's JSON format.
 * Errors are listed per lesson and per row, so the user can fix the AI answer.
 */
export function parseLessonJson(text: string): JsonImportResult {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    return { ok: false, errors: ["Dữ liệu quá lớn (tối đa khoảng 1 MB)."] };
  }
  if (!text.trim()) return { ok: false, errors: ["Chưa có dữ liệu."] };

  let data: unknown;
  try {
    data = JSON.parse(extractJson(text));
  } catch (e) {
    return { ok: false, errors: [`JSON chưa hợp lệ: ${(e as Error).message}`] };
  }

  const items = Array.isArray(data) ? data : [data];
  if (!items.length) return { ok: false, errors: ["Mảng rỗng, không có bài nào."] };

  const lessons: Lesson[] = [];
  const errors: string[] = [];
  items.forEach((item, i) => {
    const prefix = items.length > 1 ? `Bài ${i + 1}: ` : "";
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`${prefix}không phải một đối tượng JSON.`);
      return;
    }
    const r = lessonInputSchema.safeParse(item);
    if (r.success) lessons.push(r.data);
    else errors.push(...r.error.issues.slice(0, 30).map((iss) => prefix + describeIssue(iss)));
  });
  return errors.length ? { ok: false, errors } : { ok: true, lessons };
}
