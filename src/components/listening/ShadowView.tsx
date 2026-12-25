"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { deleteListeningAction, markSentencePractisedAction } from "@/app/(app)/listening/actions";
import type { FullListening } from "@/db/queries/listening";
import { pauseMs } from "@/lib/listening";
import { DeleteButton, ToastProvider, useToast } from "../lesson/shared";
import { Menu } from "../Menu";
import { Rich } from "../Rich";
import styles from "./listening.module.css";
import { YouTubePlayer, type PlayerHandle, type PlayerStatus } from "./YouTubePlayer";

/** An on/off setting remembered on this device. */
function useFlag(key: string, fallback: boolean): [boolean, (v: boolean) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      return () => window.removeEventListener("storage", cb);
    },
    () => (localStorage.getItem(key) ?? (fallback ? "1" : "0")) === "1",
    () => fallback,
  );
  return [
    value,
    (v) => {
      localStorage.setItem(key, v ? "1" : "0");
      window.dispatchEvent(new StorageEvent("storage", { key }));
    },
  ];
}

const seconds = (ms: number) => (ms / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** Listening screen: hear one sentence, repeat it in the pause, go on to the next. With `preview` nothing is saved. */
export function ShadowView({ lesson, preview = false }: { lesson: FullListening; preview?: boolean }) {
  return (
    <ToastProvider>
      <Shadow lesson={lesson} preview={preview} />
    </ToastProvider>
  );
}

function Shadow({ lesson, preview }: { lesson: FullListening; preview: boolean }) {
  const toast = useToast();
  const player = useRef<PlayerHandle>(null);
  const { sentences } = lesson;
  const [status, setStatus] = useState<PlayerStatus>("loading");
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"idle" | "playing" | "pausing">("idle");
  const [resumeAt, setResumeAt] = useState(0);
  const [script, setScript] = useState(false);
  const [tab, setTab] = useState<"list" | "full">("list");
  const [slow, setSlow] = useFlag("nn-slow", false);
  const [auto, setAuto] = useFlag("nn-autopause", true);
  const [slowRate, setSlowRate] = useState<number | null>(0.8);
  const [practised, setPractised] = useState(() => new Set(sentences.filter((s) => s.practised).map((s) => s.id)));

  const current = sentences[index];
  const isLast = index === sentences.length - 1;

  function select(i: number) {
    if (i !== index) setScript(false);
    setIndex(i);
  }
  function play(i: number) {
    if (status !== "ready") return;
    select(i);
    setPhase("playing");
    player.current?.play(sentences[i]);
  }
  function stop() {
    player.current?.pause();
    setPhase("idle");
  }
  function goTo(i: number) {
    if (i < 0 || i >= sentences.length) return;
    stop();
    select(i);
  }

  function onEnd() {
    if (!practised.has(current.id)) {
      setPractised(new Set(practised).add(current.id));
      if (!preview)
        markSentencePractisedAction(lesson.id, current.id)
          .catch(() => ({ ok: false }))
          .then((r) => r.ok || toast("Mất kết nối, chưa lưu được."));
    }
    if (!auto) return setPhase("idle");
    setResumeAt(Date.now() + pauseMs(current, slow ? (slowRate ?? 1) : 1));
    setPhase("pausing");
    if (!isLast) player.current?.cue(sentences[index + 1].startMs);
  }

  function endPause() {
    if (isLast) setPhase("idle");
    else play(index + 1);
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || el.closest("input, textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase();
    if (key === " ") {
      if (el.closest("button, a, summary")) return; // Space already presses the focused control
      if (phase === "playing") stop();
      else play(index);
    } else if (key === "r") play(index);
    else if (key === "s") setScript(!script);
    else if (key === "arrowleft") goTo(index - 1);
    else if (key === "arrowright") goTo(index + 1);
    else if (key === "n" && phase === "pausing") endPause();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <article className={styles.lesson}>
      <header className={styles.head}>
        <span className="cell num">{lesson.no}</span>
        <div>
          <h1>
            {lesson.title} {lesson.titleJa && <span lang="ja">{lesson.titleJa}</span>}
          </h1>
          <p>{[lesson.level, lesson.source, !lesson.mine && `${lesson.author} soạn`, `Đã luyện ${practised.size}/${sentences.length} câu`].filter(Boolean).join(" · ")}</p>
        </div>
        {!preview && lesson.mine && (
          <Menu
            label="Thêm thao tác với bài nghe"
            icon={
              <svg viewBox="0 0 24 24" className={styles.dots} aria-hidden="true">
                <path d="M5 12h.01M12 12h.01M19 12h.01" />
              </svg>
            }
          >
            <Link className="btn gh" href={`/listening/${lesson.id}/edit`}>
              Sửa bài
            </Link>
            <DeleteButton action={() => deleteListeningAction(lesson.id)} confirm="Bấm lần nữa để xoá với mọi người" />
          </Menu>
        )}
      </header>

      <div className={styles.split}>
        <div className={styles.stage}>
          <YouTubePlayer
            ref={player}
            videoId={lesson.videoId}
            slow={slow}
            onStatus={setStatus}
            onEnd={onEnd}
            onStop={() => setPhase("idle")}
            onFreePlay={() => play(index)}
            onSlowRate={setSlowRate}
          />
        </div>

        <section className={styles.panel} aria-label="Câu đang luyện">
          <div className={styles.now}>
            <button type="button" className={styles.arrow} disabled={index === 0} onClick={() => goTo(index - 1)} aria-label="Câu trước">
              ‹
            </button>
            <h2>
              Câu {index + 1} trên {sentences.length}
            </h2>
            <button type="button" className={styles.arrow} disabled={isLast} onClick={() => goTo(index + 1)} aria-label="Câu sau">
              ›
            </button>
          </div>

          <div className={styles.script}>
            {script ? (
              <>
                <p lang="ja">
                  <Rich text={current.script} />
                </p>
                {current.cuesVi && <p className={styles.cues}>{current.cuesVi}</p>}
              </>
            ) : (
              <p className={styles.mute}>Lời thoại đang ẩn</p>
            )}
          </div>

          {/* The row is always there, so the buttons below do not jump when the countdown appears. */}
          {auto && <div className={styles.turn}>{phase === "pausing" && <Countdown key={resumeAt} until={resumeAt} onDone={endPause} last={isLast} />}</div>}

          <div className={styles.buttons}>
            {phase === "playing" ? (
              <button type="button" className="btn bl" onClick={stop}>
                Dừng <kbd>Space</kbd>
              </button>
            ) : (
              <button type="button" className="btn bl" disabled={status !== "ready"} onClick={() => play(index)}>
                {status === "loading" ? "Đang tải video…" : phase === "pausing" ? "Nghe lại câu này" : "Nghe câu này"} <kbd>Space</kbd>
              </button>
            )}
            <button type="button" className="btn gh" aria-pressed={script} onClick={() => setScript(!script)}>
              {script ? "Ẩn lời thoại" : "Hiện lời thoại"} <kbd>S</kbd>
            </button>
          </div>

          <div className={styles.options}>
            {slowRate !== null && (
              <div className={styles.speeds} role="group" aria-label="Tốc độ">
                <button type="button" aria-pressed={slow} onClick={() => setSlow(true)}>
                  {slowRate}x
                </button>
                <button type="button" aria-pressed={!slow} onClick={() => setSlow(false)}>
                  1.0x
                </button>
              </div>
            )}
            <label className={styles.check}>
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              Dừng để nhại rồi tự sang câu sau
            </label>
          </div>
        </section>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Nội dung bài nghe">
        <button type="button" role="tab" aria-selected={tab === "list"} onClick={() => setTab("list")}>
          Từng câu
        </button>
        <button type="button" role="tab" aria-selected={tab === "full"} onClick={() => setTab("full")}>
          Toàn bộ lời thoại
        </button>
      </div>
      {tab === "list" ? (
        <ol className={styles.rows} role="tabpanel" aria-label="Từng câu">
          {sentences.map((s, i) => (
            <li key={s.id}>
              <button type="button" aria-current={i === index || undefined} onClick={() => goTo(i)}>
                <b>Câu {i + 1}</b>
                <span>{seconds(s.endMs - s.startMs)} giây</span>
                {practised.has(s.id) && <span className={styles.done}>Đã luyện</span>}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <section className={styles.passage} role="tabpanel" aria-label="Toàn bộ lời thoại">
          <p lang="ja">
            {sentences.map((s, i) => (
              <span key={s.id} aria-current={i === index || undefined}>
                <Rich text={s.script} />
              </span>
            ))}
          </p>
        </section>
      )}
    </article>
  );
}

/** Time left to repeat the sentence. Always outside the video, as YouTube requires. */
function Countdown({ until, onDone, last }: { until: number; onDone: () => void; last: boolean }) {
  const [left, setLeft] = useState(() => Math.max(0, until - Date.now()));
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const t = setInterval(() => {
      const ms = until - Date.now();
      setLeft(Math.max(0, ms));
      if (ms > 0) return;
      clearInterval(t);
      done();
    }, 100);
    return () => clearInterval(t);
  }, [until]);
  return (
    <div className={styles.countdown}>
      <span>
        Đến lượt bạn nhại lại: <b>{Math.ceil(left / 1000)}</b> giây
      </span>
      <button type="button" className="btn rv" onClick={onDone}>
        {last ? "Kết thúc" : "Bỏ qua"} <kbd>N</kbd>
      </button>
    </div>
  );
}
