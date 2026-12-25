"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { discardListeningDraftAction, saveListeningAction, saveListeningDraftAction } from "@/app/(app)/listening/actions";
import type { FullListening } from "@/db/queries/listening";
import { formatTime, parseTime, parseTranscript, parseVideoId, setTimes, splitSentence, tidyTranscript } from "@/lib/listening";
import { listeningLessonSchema, MAX_SENTENCES, type EditorListening, type EditorSentence } from "@/lib/listening-schema";
import { LEVELS } from "@/lib/lesson-schema";
import ed from "../editor/editor.module.css";
import { Field, SyntaxHint } from "../editor/parts";
import { SaveState, time, useAutosave } from "../editor/useAutosave";
import styles from "./listening.module.css";
import { ShadowView } from "./ShadowView";
import { YouTubePlayer, type PlayerHandle, type PlayerStatus } from "./YouTubePlayer";

const STEPS = [
  ["video", "Video & bản chép lời"],
  ["sentences", "Câu"],
  ["preview", "Xem trước & Lưu"],
] as const;
type Step = (typeof STEPS)[number][0];
type Issue = { step: Step; row?: number; message: string };

const newSentence = (s: Partial<EditorSentence>): EditorSentence => ({
  key: crypto.randomUUID(),
  id: null,
  startMs: 0,
  endMs: 0,
  script: "",
  cuesVi: "",
  pauseFactor: 1.2,
  ...s,
});
const empty = (): EditorListening => ({ no: "", title: "", titleJa: "", level: "N3", source: "", link: "", durationMs: 0, sentences: [] });
const fromLesson = (l: FullListening): EditorListening => ({
  no: String(l.no),
  title: l.title,
  titleJa: l.titleJa,
  level: l.level,
  source: l.source,
  link: `https://youtu.be/${l.videoId}`,
  durationMs: l.durationMs,
  sentences: l.sentences.map((s) => ({ key: s.id, id: s.id, startMs: s.startMs, endMs: s.endMs, script: s.script, cuesVi: s.cuesVi, pauseFactor: s.pauseFactor })),
});
const toInput = ({ link, no, ...d }: EditorListening) => ({ ...d, no: no ? Number(no) : undefined, videoId: parseVideoId(link) ?? "" });

/** Editor for new and existing listening lessons: video and transcript, then the sentences, then a preview. */
export function ListeningEditor({ lesson, draft }: { lesson: FullListening | null; draft: { data: EditorListening; savedAt: string } | null }) {
  const lessonId = lesson?.id ?? null;
  const initial = () => (lesson ? fromLesson(lesson) : empty());
  const [data, setData] = useState<EditorListening>(() => draft?.data ?? initial());
  const [restored, setRestored] = useState(Boolean(draft));
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState<Step>(lesson ? "sentences" : "video");
  const [note, setNote] = useState("");
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  const { draftState, savedAt, setLeaving, reset } = useAutosave(lessonId, data, dirty, saveListeningDraftAction, draft?.savedAt ?? null);
  const player = useRef<PlayerHandle>(null);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>("loading");

  const videoId = parseVideoId(data.link);
  const { valid, issues } = useMemo(() => {
    const r = listeningLessonSchema.safeParse(toInput(data));
    if (r.success) return { valid: r.data, issues: [] as Issue[] };
    return {
      valid: null,
      issues: r.error.issues.map(({ path, message }): Issue => {
        const row = path[0] === "sentences" && typeof path[1] === "number" ? path[1] : undefined;
        return { step: path[0] === "sentences" ? "sentences" : "video", row, message };
      }),
    };
  }, [data]);
  const untouched = !lesson && !dirty && !restored;

  function update(next: (d: EditorListening) => EditorListening) {
    setData(next);
    setDirty(true);
    setServerErrors([]);
  }
  const patch = (p: Partial<EditorListening>) => update((d) => ({ ...d, ...p }));
  const setSentences = (f: (s: EditorSentence[]) => EditorSentence[]) => update((d) => ({ ...d, sentences: f(d.sentences) }));

  function go(s: Step) {
    player.current?.pause();
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function discardDraft() {
    await discardListeningDraftAction(lessonId);
    setData(initial());
    setRestored(false);
    setDirty(false);
    setNote("");
    reset();
  }

  function save() {
    if (!valid) return go("preview");
    startSaving(async () => {
      setLeaving(true);
      const r = await saveListeningAction(lessonId, valid) // redirects on success
        .catch(() => ({ ok: false as const, errors: ["Mất kết nối, chưa lưu được."] }));
      setLeaving(false);
      if (r && !r.ok) {
        setServerErrors(r.errors);
        go("preview");
      }
    });
  }

  const stepIndex = STEPS.findIndex(([k]) => k === step);
  const shownIssues = untouched ? [] : issues;

  return (
    <div className={ed.wrap}>
      <div className={ed.head}>
        <h1>
          {lesson ? "Sửa bài nghe" : "Soạn bài nghe"}
          {data.title && <small>{data.title}</small>}
        </h1>
        <Link className="btn gh" href={lesson ? `/listening/${lesson.id}` : "/listening"}>
          {lesson ? "Quay lại bài" : "Huỷ"}
        </Link>
      </div>

      {restored && savedAt && (
        <div className={ed.banner} role="status">
          <span>Đã mở lại bản nháp lưu lúc {time(savedAt)}.</span>
          <button type="button" className="btn gh" onClick={discardDraft}>
            {lesson ? "Bỏ nháp, dùng bản đã lưu" : "Bỏ nháp, làm lại từ đầu"}
          </button>
        </div>
      )}

      <nav className={`${ed.stepper} ${styles.stepper}`} aria-label="Các bước soạn bài nghe">
        {STEPS.map(([key, label], i) => (
          <button key={key} type="button" className={`${ed.step} ${step === key ? ed.on : ""}`} aria-current={step === key ? "step" : undefined} onClick={() => go(key)}>
            <i>{i + 1}</i>
            {label}
            {key === "sentences" && data.sentences.length > 0 && <small>({data.sentences.length})</small>}
            {shownIssues.some((x) => x.step === key) && <span className={ed.dot} aria-label="có lỗi" />}
          </button>
        ))}
      </nav>

      {step === "preview" ? (
        <Preview valid={valid} issues={issues} serverErrors={serverErrors} onGo={go} />
      ) : (
        <div className={videoId ? styles.split : undefined}>
          {videoId && (
            <div className={styles.stage}>
              <YouTubePlayer
                key={videoId}
                ref={player}
                videoId={videoId}
                slow={false}
                onStatus={setPlayerStatus}
                onDuration={(durationMs) => setData((d) => ({ ...d, durationMs }))} // not an edit: no draft
              />
              <Position player={player} />
            </div>
          )}
          {step === "video" ? (
            <VideoStep
              data={data}
              patch={patch}
              issues={shownIssues.filter((x) => x.step === "video")}
              onSentences={(sentences, message) => {
                patch({ sentences });
                setNote(message);
                go("sentences");
              }}
            />
          ) : (
            <SentenceStep
              data={data}
              setSentences={setSentences}
              issues={shownIssues}
              note={note}
              player={videoId && playerStatus === "ready" ? player : null}
            />
          )}
        </div>
      )}

      <div className={`${ed.footer} ${styles.footer}`}>
        <SaveState draftState={draftState} savedAt={savedAt} dirty={dirty} untouched={untouched} issues={issues.length} />
        <button type="button" className="btn gh" disabled={stepIndex === 0} onClick={() => go(STEPS[stepIndex - 1][0])}>
          ← Trước
        </button>
        {step !== "preview" && (
          <button type="button" className="btn gh" onClick={() => go(STEPS[stepIndex + 1][0])}>
            Tiếp →
          </button>
        )}
        <button type="button" className="btn bl" onClick={save} disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu bài nghe"}
        </button>
      </div>
    </div>
  );
}

/** Where the video is now, to line up the sentence buttons with what is heard. */
function Position({ player }: { player: React.RefObject<PlayerHandle | null> }) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setMs(player.current?.nowMs() ?? 0), 100);
    return () => clearInterval(t);
  }, [player]);
  return (
    <p className={styles.position}>
      Video đang ở <b>{formatTime(ms)}</b>
    </p>
  );
}

function VideoStep({
  data,
  patch,
  issues,
  onSentences,
}: {
  data: EditorListening;
  patch: (p: Partial<EditorListening>) => void;
  issues: Issue[];
  onSentences: (s: EditorSentence[], message: string) => void;
}) {
  const [text, setText] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const [tidy, setTidy] = useState(true);
  const pasted = useRef(false);
  const videoId = parseVideoId(data.link);
  const badLink = data.link.trim() !== "" && !videoId;

  function split(text: string) {
    const start = from.trim() ? parseTime(from) : 0;
    const end = to.trim() ? parseTime(to) : Infinity;
    if (start === null || end === null || start >= end) return setError("Khoảng thời gian chưa đúng. Hãy gõ dạng 0:05 và 1:00.");
    const { segments, badLines } = parseTranscript(text, data.durationMs);
    const inRange = segments.filter((s) => s.startMs >= start && s.startMs < end).map((s) => ({ ...s, endMs: Math.min(s.endMs, end) }));
    const { segments: picked, dropped } = tidy ? tidyTranscript(inRange) : { segments: inRange, dropped: [] };
    if (!picked.length) return setError("Không thấy câu nào có mốc giờ. Bản chép lời phải có mốc dạng 0:05 ở mỗi đoạn.");
    if (picked.length > MAX_SENTENCES)
      return setError(`Có ${picked.length} đoạn, nhiều hơn ${MAX_SENTENCES} câu của một bài. Hãy giới hạn khoảng thời gian.`);
    if (data.sentences.length && !sure) return setSure(true);
    onSentences(
      picked.map((s) => newSentence(s)),
      `Đã lấy ${picked.length} câu.${dropped.length ? ` Đã bỏ câu hỏi và đoạn đọc lại ở ${dropped.map((d) => `${formatTime(d.startMs, false)}–${formatTime(d.endMs, false)}`).join(", ")}.` : ""}${badLines.length ? ` Không hiểu dòng ${badLines.join(", ")} trong bản chép lời.` : ""}`,
    );
  }

  return (
    <div className={styles.column}>
      <section className={ed.card} aria-labelledby="info-title">
        <h2 id="info-title">Video và thông tin bài</h2>
        <div className={ed.fields}>
          <Field label="Link YouTube" required wide max={500} value={data.link} onChange={(link) => patch(parseVideoId(link) === videoId ? { link } : { link, durationMs: 0 })} placeholder="https://www.youtube.com/watch?v=…" invalid={badLink} />
          {badLink && <p className={styles.error} role="alert">Link này không phải video YouTube.</p>}
          <Field label="Tên bài (tiếng Việt)" required wide max={200} value={data.title} onChange={(title) => patch({ title })} invalid={issues.length > 0 && !data.title.trim()} />
          <Field label="Tên bài (tiếng Nhật)" wide ja max={200} value={data.titleJa} onChange={(titleJa) => patch({ titleJa })} />
          <label className={ed.field}>
            <span>Bài số</span>
            <input className="inp" inputMode="numeric" value={data.no} maxLength={4} placeholder="Tự đánh số" onChange={(e) => patch({ no: e.target.value.replace(/\D/g, "") })} />
          </label>
          <label className={ed.field}>
            <span>Cấp độ</span>
            <select className="inp" value={data.level} onChange={(e) => patch({ level: e.target.value as EditorListening["level"] })}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <Field label="Nguồn (sách, số bài)" wide ja max={300} value={data.source} onChange={(source) => patch({ source })} />
        </div>
      </section>

      <section className={ed.card} aria-labelledby="transcript-title">
        <h2 id="transcript-title">Bản chép lời</h2>
        <ol className={styles.guide}>
          <li>
            Mở video trên{" "}
            {videoId ? (
              <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
                YouTube
              </a>
            ) : (
              "YouTube"
            )}
            , bấm &quot;…thêm&quot; ở phần mô tả rồi bấm &quot;Hiện bản chép lời&quot;.
          </li>
          <li>Bôi đen toàn bộ chữ trong khung bản chép lời, cả mốc giờ, rồi copy.</li>
          <li>Dán vào ô dưới đây. App tự chia thành câu.</li>
        </ol>
        <textarea
          className={`inp ${ed.big}`}
          aria-label="Bản chép lời"
          lang="ja"
          value={text}
          placeholder={"0:05\nこんにちは。\n0:08\nお元気ですか。"}
          onPaste={() => {
            pasted.current = true;
          }}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
            setSure(false);
            // A paste needs no further click, unless it would replace sentences or the video is still missing.
            if (pasted.current && videoId && !data.sentences.length) split(e.target.value);
            pasted.current = false;
          }}
        />
        <label className={styles.check}>
          <input type="checkbox" checked={tidy} onChange={(e) => setTidy(e.target.checked)} />
          Tự ghép thành câu, bỏ khoảng trắng thừa, câu hỏi và đoạn đọc lại
        </label>
        <div className={styles.rangeRow}>
          <label className={ed.field}>
            <span>Chỉ lấy từ phút</span>
            <input className="inp" value={from} maxLength={8} placeholder="0:00" onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={ed.field}>
            <span>đến phút</span>
            <input className="inp" value={to} maxLength={8} placeholder="Hết video" onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className="btn" disabled={!text.trim()} onClick={() => split(text)} onBlur={() => setSure(false)}>
            {sure ? `Bấm lần nữa để thay ${data.sentences.length} câu đang có` : "Tách thành câu"}
          </button>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <p className={ed.hint}>Hãy chọn đoạn mà video chưa hiện lời thoại trên hình.</p>
      </section>
    </div>
  );
}

function SentenceStep({
  data,
  setSentences,
  issues,
  note,
  player,
}: {
  data: EditorListening;
  setSentences: (f: (s: EditorSentence[]) => EditorSentence[]) => void;
  issues: Issue[];
  note: string;
  player: React.RefObject<PlayerHandle | null> | null;
}) {
  const list = data.sentences;
  const full = list.length >= MAX_SENTENCES;
  const [noSplit, setNoSplit] = useState<string | null>(null);
  const edit = (i: number, p: Partial<EditorSentence>) => setSentences((l) => l.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const replace = (i: number, count: number, ...by: EditorSentence[]) => setSentences((l) => l.toSpliced(i, count, ...by));
  const retime = (i: number, to: { startMs?: number; endMs?: number }) => setSentences((l) => setTimes(l, i, to));

  function split(i: number, card: HTMLElement) {
    const parts = splitSentence(list[i], card.querySelector("textarea")!.selectionStart);
    setNoSplit(parts ? null : list[i].key);
    if (parts) replace(i, 1, parts[0], newSentence({ ...parts[1], pauseFactor: list[i].pauseFactor }));
  }
  function merge(i: number) {
    const [a, b] = [list[i], list[i + 1]];
    replace(i, 2, { ...a, endMs: b.endMs, script: a.script + b.script, cuesVi: [a.cuesVi, b.cuesVi].filter(Boolean).join("\n") });
  }

  return (
    <div className={styles.column}>
      {note && (
        <p className={ed.banner} role="status">
          <span>{note}</span>
        </p>
      )}
      <p className={ed.hint}>Phụ đề tự động có thể sai chữ, và mốc giờ giữa đoạn là ước lượng. Hãy nghe thử và chỉnh câu nào bị lệch.</p>
      <SyntaxHint />

      {list.map((s, i) => {
        const errors = issues.filter((x) => x.step === "sentences" && x.row === i);
        return (
          <section key={s.key} className={`${ed.item} ${styles.sentence} ${errors.length ? ed.badItem : ""}`} aria-label={`Câu ${i + 1}`}>
            <div className={ed.itemHead}>
              <b>Câu {i + 1}</b>
              <button type="button" className="btn" disabled={!player || s.endMs <= s.startMs} onClick={() => player?.current?.play(s)}>
                Nghe thử
              </button>
              <button type="button" className={`${ed.mini} ${ed.del}`} onClick={() => replace(i, 1)} aria-label={`Xoá câu ${i + 1}`}>
                ✕
              </button>
            </div>
            <Field label="Lời thoại" multiline ja rich max={500} value={s.script} onChange={(script) => edit(i, { script })} />
            <div className={styles.times}>
              <TimeBox label="Đầu câu" ms={s.startMs} player={player} onChange={(startMs) => retime(i, { startMs })} />
              <TimeBox label="Cuối câu" ms={s.endMs} player={player} onChange={(endMs) => retime(i, { endMs })} />
            </div>
            {errors.length > 0 && (
              <ul className={ed.errs}>
                {errors.map((x, k) => (
                  <li key={k}>{x.message}</li>
                ))}
              </ul>
            )}
            <div className={ed.row}>
              <button type="button" className="btn gh" disabled={full} onClick={(e) => split(i, e.currentTarget.closest("section")!)}>
                Tách tại con trỏ
              </button>
              <button type="button" className="btn gh" disabled={i === list.length - 1} onClick={() => merge(i)}>
                Gộp với câu sau
              </button>
            </div>
            {noSplit === s.key && <p className={styles.error} role="alert">Bấm vào giữa lời thoại, ở chỗ muốn cắt, rồi bấm Tách.</p>}
            <details>
              <summary>Ghi chú nhịp và thời gian dừng</summary>
              <div className={ed.fields}>
                <Field label="Ghi chú nhịp, ngữ điệu" multiline wide max={500} value={s.cuesVi} onChange={(cuesVi) => edit(i, { cuesVi })} />
                <label className={ed.field}>
                  <span>Dừng để nhại bằng mấy lần câu</span>
                  <select className="inp" value={s.pauseFactor} onChange={(e) => edit(i, { pauseFactor: Number(e.target.value) })}>
                    {[1, 1.2, 1.5, 2, 2.5, 3].map((f) => (
                      <option key={f} value={f}>
                        {f.toLocaleString("vi-VN")} lần
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </details>
          </section>
        );
      })}

      <button
        type="button"
        className="btn"
        disabled={full}
        onClick={() => {
          const startMs = list.at(-1)?.endMs ?? 0;
          setSentences((l) => [...l, newSentence({ startMs, endMs: Math.min(startMs + 3000, data.durationMs || Infinity) })]);
        }}
      >
        Thêm câu
      </button>
    </div>
  );
}

/** One boundary of a sentence: take it from the video's position, or nudge it by a tenth of a second. */
function TimeBox({
  label,
  ms,
  player,
  onChange,
}: {
  label: string;
  ms: number;
  player: React.RefObject<PlayerHandle | null> | null;
  onChange: (ms: number) => void;
}) {
  return (
    <div className={styles.time} role="group" aria-label={label}>
      <button type="button" className="btn gh" disabled={!player} title="Lấy vị trí hiện tại của video" onClick={() => onChange(player?.current?.nowMs() ?? ms)}>
        {label}
      </button>
      <button type="button" className={ed.mini} aria-label={`${label} sớm hơn 0,1 giây`} onClick={() => onChange(Math.max(0, ms - 100))}>
        −
      </button>
      <output>{formatTime(ms)}</output>
      <button type="button" className={ed.mini} aria-label={`${label} muộn hơn 0,1 giây`} onClick={() => onChange(ms + 100)}>
        +
      </button>
    </div>
  );
}

function Preview({
  valid,
  issues,
  serverErrors,
  onGo,
}: {
  valid: (Omit<FullListening, "id" | "no" | "mine" | "author" | "sentences"> & { no?: number; sentences: Omit<FullListening["sentences"][number], "id" | "practised">[] }) | null;
  issues: Issue[];
  serverErrors: string[];
  onGo: (s: Step) => void;
}) {
  if (!valid || serverErrors.length)
    return (
      <section className={ed.card} aria-labelledby="preview-title">
        <h2 id="preview-title">Cần sửa trước khi lưu</h2>
        <ul className={ed.issues}>
          {issues.map((x, i) => (
            <li key={i}>
              <button type="button" onClick={() => onGo(x.step)}>
                {x.row !== undefined && `Câu ${x.row + 1}: `}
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
  return (
    <>
      <p className={ed.banner}>
        <span>Đây là bài nghe sẽ hiện ra với mọi tài khoản sau khi lưu. Bạn có thể nghe thử từng câu; tiến độ khi xem trước không được lưu.</span>
      </p>
      <ShadowView
        preview
        lesson={{ ...valid, id: "preview", mine: true, author: "", no: valid.no ?? 0, sentences: valid.sentences.map((s, i) => ({ ...s, id: String(i), practised: false })) }}
      />
    </>
  );
}
