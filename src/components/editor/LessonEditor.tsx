"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { discardDraftAction, saveDraftAction, saveLessonAction } from "@/app/(app)/lessons/actions";
import type { FullLesson } from "@/db/queries/lessons";
import {
  LEVELS_LIST,
  STEPS,
  emptyLesson,
  fromLesson,
  isBlankVocab,
  toPayload,
  validateEditor,
  vocabFromTable,
  type EditorIssue,
  type EditorLesson,
  type Level,
  type StepKey,
} from "@/lib/editor-model";
import type { Lesson } from "@/lib/lesson-schema";
import { LessonView } from "../lesson/LessonView";
import { Field } from "./parts";
import { GrammarStep, QuizStep, TransStep } from "./SectionSteps";
import { StartPanel, type StartMode } from "./StartPanel";
import { VocabStep } from "./VocabStep";
import styles from "./editor.module.css";

type Draft = { data: EditorLesson; savedAt: string } | null;
type DraftState = "idle" | "saving" | "saved" | "error";

const time = (iso: string) => new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

/**
 * One editor for new and existing lessons: three ways to start (AI JSON, pasted table, blank),
 * a stepper over the lesson's parts, a debounced draft autosave and a full preview before saving.
 */
export function LessonEditor({ lessonId, initial, draft }: { lessonId: string | null; initial: EditorLesson | null; draft: Draft }) {
  const [data, setData] = useState<EditorLesson>(() => draft?.data ?? initial ?? emptyLesson());
  const [restored, setRestored] = useState(Boolean(draft));
  const [step, setStep] = useState<StepKey>(lessonId ? "vocab" : "info");
  const [start, setStart] = useState<StartMode | null>(lessonId || draft ? null : "json");
  const [dirty, setDirty] = useState(false);
  const [draftState, setDraftState] = useState<DraftState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(draft?.savedAt ?? null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  const leaving = useRef(false);

  const { lesson, issues } = useMemo(() => validateEditor(data), [data]);
  const issuesBy = useMemo(() => {
    const m: Record<string, Set<number>> = {};
    for (const iss of issues) (m[iss.step] ??= new Set()).add(iss.row ?? -1);
    return m;
  }, [issues]);
  // Do not report missing fields on a form nobody has touched yet.
  const untouched = !lessonId && !dirty && !restored;
  // A new lesson starts with the three ways to fill it in; the editor itself comes after one is chosen.
  const importing = !lessonId && start !== null;
  const bad = (s: StepKey) => issuesBy[s] ?? new Set<number>();

  function update(next: EditorLesson | ((d: EditorLesson) => EditorLesson)) {
    setData(next);
    setDirty(true);
    setServerErrors([]);
  }
  const patch = (p: Partial<EditorLesson>) => update((d) => ({ ...d, ...p }));

  // Autosave the draft ~1 s after the last change.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      setDraftState("saving");
      saveDraftAction(lessonId, data)
        .then((r) => {
          setDraftState(r.ok ? "saved" : "error");
          if (r.ok) setSavedAt(new Date().toISOString());
        })
        .catch(() => setDraftState("error"));
    }, 1000);
    return () => clearTimeout(t);
  }, [data, dirty, lessonId]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function go(s: StepKey) {
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function loadLesson(l: Lesson) {
    update(fromLesson(l));
    setStart(null);
    go("info");
  }

  function addRows(rows: Parameters<typeof vocabFromTable>[0]) {
    update((d) => ({ ...d, vocab: [...d.vocab.filter((v) => !isBlankVocab(v)), ...vocabFromTable(rows)] }));
    setStart(null);
    go("vocab");
  }

  async function discardDraft() {
    await discardDraftAction(lessonId);
    setData(initial ?? emptyLesson());
    setRestored(false);
    setDirty(false);
    setSavedAt(null);
    setDraftState("idle");
    if (!lessonId) setStart("json");
  }

  function save() {
    if (!lesson) {
      go("preview");
      return;
    }
    const { lesson: input, ids } = toPayload(data);
    startSaving(async () => {
      leaving.current = true;
      const r = await saveLessonAction(lessonId, { lesson: input, ids }); // redirects on success
      leaving.current = false;
      if (r && !r.ok) {
        setServerErrors(r.errors);
        go("preview");
      }
    });
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const counts: Partial<Record<StepKey, number>> = {
    vocab: data.vocab.filter((v) => !isBlankVocab(v)).length,
    grammar: data.grammar.length,
    gquiz: data.gquiz.length,
    trans: data.trans.length,
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h1>
          {lessonId ? "Sửa bài học" : "Thêm bài học mới"}
          {data.title && <small>{data.title}</small>}
        </h1>
        <Link className="btn gh" href={lessonId ? `/lessons/${lessonId}` : "/"}>
          {lessonId ? "Quay lại bài" : "Huỷ"}
        </Link>
      </div>

      {restored && savedAt && (
        <div className={styles.banner} role="status">
          <span>Đã mở lại bản nháp lưu lúc {time(savedAt)}.</span>
          <button type="button" className="btn gh" onClick={discardDraft}>
            {lessonId ? "Bỏ nháp, dùng bản đã lưu" : "Bỏ nháp, làm lại từ đầu"}
          </button>
        </div>
      )}

      {lessonId ? (
        <details className={`${styles.card} ${styles.more}`} open={start !== null} onToggle={(e) => !e.currentTarget.open && setStart(null)}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Nhập thêm từ JSON hoặc bảng từ vựng</summary>
          <StartPanel mode={start} onMode={(m) => setStart(start === m ? null : m)} editing onLesson={loadLesson} onRows={addRows} />
        </details>
      ) : (
        <StartPanel
          mode={start ?? "blank"}
          onMode={(m) => setStart(m === "blank" ? null : m)}
          editing={false}
          onLesson={loadLesson}
          onRows={addRows}
        />
      )}

      {!importing && (
        <>
          <nav className={styles.stepper} aria-label="Các bước soạn bài">
            {STEPS.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className={`${styles.step} ${step === s.key ? styles.on : ""}`}
                aria-current={step === s.key ? "step" : undefined}
                onClick={() => go(s.key)}
              >
                <i>{i + 1}</i>
                {s.label}
                {counts[s.key] ? <small>({counts[s.key]})</small> : null}
                {!untouched && s.key !== "preview" && issuesBy[s.key] && <span className={styles.dot} aria-label="có lỗi" />}
              </button>
            ))}
          </nav>

          {step === "info" && <InfoStep data={data} onChange={patch} issues={untouched ? [] : issues.filter((x) => x.step === "info")} />}
          {step === "vocab" && <VocabStep rows={data.vocab} onChange={(vocab) => patch({ vocab })} badRows={bad("vocab")} />}
          {step === "grammar" && <GrammarStep items={data.grammar} onChange={(grammar) => patch({ grammar })} badRows={bad("grammar")} />}
          {step === "gquiz" && <QuizStep items={data.gquiz} onChange={(gquiz) => patch({ gquiz })} badRows={bad("gquiz")} />}
          {step === "trans" && <TransStep items={data.trans} onChange={(trans) => patch({ trans })} badRows={bad("trans")} />}
          {step === "preview" && (
            <PreviewStep lesson={lesson} issues={issues} serverErrors={serverErrors} onGo={go} lessonNo={data.no} />
          )}

          <div className={styles.footer}>
            <span className={`${styles.saveState} ${draftState === "error" ? styles.err : ""}`} aria-live="polite">
              {draftState === "saving"
                ? "Đang lưu nháp…"
                : draftState === "error"
                  ? "Chưa lưu được nháp (mất kết nối?)"
                  : savedAt && dirty
                    ? `Đã lưu nháp lúc ${time(savedAt)}`
                    : untouched
                      ? "Chưa có gì để lưu"
                      : issues.length
                        ? `Còn ${issues.length} lỗi cần sửa`
                        : "Sẵn sàng lưu"}
            </span>
            <button type="button" className="btn gh" disabled={stepIndex === 0} onClick={() => go(STEPS[stepIndex - 1].key)}>
              ← Trước
            </button>
            {step !== "preview" && (
              <button type="button" className="btn gh" onClick={() => go(STEPS[stepIndex + 1].key)}>
                Tiếp →
              </button>
            )}
            <button type="button" className="btn bl" onClick={save} disabled={saving}>
              {saving ? "Đang lưu…" : "Lưu bài học"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function InfoStep({ data, onChange, issues }: { data: EditorLesson; onChange: (p: Partial<EditorLesson>) => void; issues: EditorIssue[] }) {
  return (
    <section className={styles.card} aria-labelledby="info-title">
      <h2 id="info-title">Thông tin bài</h2>
      <div className={styles.fields}>
        <Field label="Tên bài (tiếng Việt)" required wide max={200} value={data.title} onChange={(title) => onChange({ title })} placeholder="Hình ảnh của màu sắc" invalid={issues.length > 0 && !data.title.trim()} />
        <Field label="Tên bài (tiếng Nhật)" ja max={200} value={data.titleJa} onChange={(titleJa) => onChange({ titleJa })} placeholder="色のイメージ" />
        <label className={styles.field}>
          <span>Bài số</span>
          <input
            className="inp"
            inputMode="numeric"
            value={data.no}
            maxLength={4}
            placeholder="Tự đánh số nếu để trống"
            onChange={(e) => onChange({ no: e.target.value.replace(/\D/g, "") })}
          />
        </label>
        <label className={styles.field}>
          <span>Cấp độ</span>
          <select className="inp" value={data.level} onChange={(e) => onChange({ level: e.target.value as Level })}>
            {LEVELS_LIST.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <Field label="Chủ đề" max={300} value={data.topic} onChange={(topic) => onChange({ topic })} />
        <Field label="Nguồn (sách, số bài)" wide ja max={300} value={data.source} onChange={(source) => onChange({ source })} />
      </div>
      {issues.length > 0 && (
        <ul className={styles.errs}>
          {issues.map((x, i) => (
            <li key={i}>{x.message}</li>
          ))}
        </ul>
      )}
      <p className={styles.hint}>Chỉ bắt buộc: tên bài và ít nhất 1 từ vựng có Từ + Nghĩa. Các bước khác có thể bỏ trống.</p>
    </section>
  );
}

/** Lesson as the study screen will show it, built from the validated editor state. */
function toPreview(l: Lesson, no: string): FullLesson {
  const id = (p: string, i: number) => `preview-${p}-${i}`;
  return {
    id: "preview",
    no: no ? Number(no) : (l.no ?? 0),
    title: l.title,
    titleJa: l.titleJa,
    level: l.level,
    topic: l.topic,
    source: l.source,
    mine: true,
    sharedWith: [],
    vocab: l.vocab.map((v, i) => ({ id: id("v", i), ...v })),
    grammar: l.grammar.map((g, i) => ({ id: id("g", i), ...g })),
    gquiz: l.gquiz.map((q, i) => ({ id: id("q", i), ...q })),
    trans: l.trans.map((t, i) => ({ id: id("t", i), ...t })),
    progress: { status: "new", kanjiBest: null, grammarBest: null, vocab: {}, translations: {} },
  };
}

function PreviewStep({
  lesson,
  issues,
  serverErrors,
  onGo,
  lessonNo,
}: {
  lesson: Lesson | null;
  issues: EditorIssue[];
  serverErrors: string[];
  onGo: (s: StepKey) => void;
  lessonNo: string;
}) {
  if (!lesson || serverErrors.length) {
    return (
      <section className={styles.card} aria-labelledby="preview-title">
        <h2 id="preview-title">Cần sửa trước khi lưu</h2>
        <ul className={styles.issues}>
          {issues.map((x, i) => (
            <li key={i}>
              <button type="button" onClick={() => onGo(x.step)}>
                {x.message} →
              </button>
            </li>
          ))}
          {serverErrors.map((e, i) => (
            <li key={`s${i}`}>
              <button type="button" disabled>
                {e}
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <div className={styles.wrap}>
      <p className={styles.banner}>
        <span>Đây là bài học sẽ hiện ra sau khi lưu. Bạn có thể thử các tab; tiến độ khi xem trước không được lưu.</span>
      </p>
      <LessonView lesson={toPreview(lesson, lessonNo)} preview />
    </div>
  );
}
