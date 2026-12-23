"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import {
  deleteLessonAction,
  recordQuizScoreAction,
  saveTranslationAction,
  setShareAction,
  setStatusAction,
  setVocabStateAction,
} from "@/app/(app)/lessons/(study)/[id]/actions";
import type { FullLesson, LessonStatus } from "@/db/queries/lessons";
import { warmUpVoices } from "@/lib/speech";
import { FlashcardTab } from "./FlashcardTab";
import { GrammarQuizTab } from "./GrammarQuizTab";
import { GrammarTab } from "./GrammarTab";
import { KanjiQuizTab } from "./KanjiQuizTab";
import { ToastProvider, useToast } from "./shared";
import { TranslateTab } from "./TranslateTab";
import { VocabTab } from "./VocabTab";
import styles from "./lesson.module.css";

const TABS = [
  ["vocab", "Từ vựng", "単語"],
  ["flash", "Flashcard", "カード"],
  ["kquiz", "Quiz Kanji", "漢字"],
  ["grammar", "Ngữ pháp", "文法"],
  ["gquiz", "Quiz ngữ pháp", "文法テスト"],
  ["trans", "Luyện dịch", "翻訳"],
] as const;
export type TabKey = (typeof TABS)[number][0];
const isTab = (t: string | null): t is TabKey => TABS.some(([k]) => k === t);

const STATUS: Record<LessonStatus, string> = { new: "Chưa học", doing: "Đang học", done: "Đã hoàn thành" };
const TAB_KEY = "nn-tab";
const noopSubscribe = () => () => {};
const omitId = <T extends { id: string }>({ id, ...rest }: T) => (void id, rest);

export type VocabState = Record<string, "known" | "review">;

/**
 * The study screen. With `preview` (used by the lesson editor) nothing is saved,
 * the URL and remembered tab are left alone, and the lesson actions are hidden.
 */
type Props = { lesson: FullLesson; preview?: boolean; canShare?: boolean };

export function LessonView(props: Props) {
  return (
    <ToastProvider>
      <LessonInner {...props} />
    </ToastProvider>
  );
}

function LessonInner({ lesson, preview = false, canShare = false }: Props) {
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const params = useSearchParams();
  const urlTab = params.get("tab");
  // Last-used tab from localStorage (null on the server, so hydration matches).
  const savedTab = useSyncExternalStore(
    noopSubscribe,
    () => localStorage.getItem(TAB_KEY),
    () => null,
  );
  const [chosenTab, setTab] = useState<TabKey | null>(null);
  const tab: TabKey = chosenTab ?? (preview ? "vocab" : isTab(urlTab) ? urlTab : isTab(savedTab) ? savedTab : "vocab");

  // Progress lives here and is saved in the background, so the UI never waits on the network.
  const [status, setStatus] = useState(lesson.progress.status);
  const [vocabState, setVocabState] = useState<VocabState>(lesson.progress.vocab);
  const [kanjiBest, setKanjiBest] = useState(lesson.progress.kanjiBest);
  const [grammarBest, setGrammarBest] = useState(lesson.progress.grammarBest);
  const [answers, setAnswers] = useState<Record<string, string>>(lesson.progress.translations);

  useEffect(warmUpVoices, []);

  function openTab(t: TabKey) {
    setTab(t);
    if (preview) return;
    localStorage.setItem(TAB_KEY, t);
    // Native history keeps the URL shareable without a server round trip.
    window.history.replaceState(null, "", `?tab=${t}`);
  }

  const save = (p: Promise<{ ok: boolean }> | null) =>
    p?.then((r) => !r.ok && toast("Không lưu được tiến độ. Hãy thử lại.")).catch(() => toast("Mất kết nối, chưa lưu được."));

  // Any activity moves a new lesson to "in progress" (the server does the same).
  const touched = () => setStatus((s) => (s === "new" ? "doing" : s));

  const markVocab = (vocabId: string, state: "known" | "review" | null) => {
    setVocabState((prev) => {
      const next = { ...prev };
      if (state) next[vocabId] = state;
      else delete next[vocabId];
      return next;
    });
    touched();
    save(preview ? null : setVocabStateAction(lesson.id, vocabId, state));
  };

  const finishQuiz = (kind: "kanji" | "grammar", pct: number) => {
    if (kind === "kanji") setKanjiBest((b) => Math.max(b ?? 0, pct));
    else setGrammarBest((b) => Math.max(b ?? 0, pct));
    touched();
    save(preview ? null : recordQuizScoreAction(lesson.id, kind, pct));
  };

  const checkTranslation = (translationId: string, answer: string) => {
    setAnswers((a) => ({ ...a, [translationId]: answer }));
    touched();
    save(preview ? null : saveTranslationAction(lesson.id, translationId, answer));
  };

  const known = lesson.vocab.filter((v) => vocabState[v.id] === "known").length;
  const doneTrans = lesson.trans.filter((t) => t.id in answers).length;

  return (
    <>
      <section className={styles.lh} data-k={lesson.titleJa.slice(0, 1)}>
        <div className={styles.row}>
          <span className="chip">{preview && !lesson.no ? "Bài mới" : `Bài ${lesson.no}`}</span>
          <span className="chip pk">{lesson.level}</span>
          {lesson.topic && <span className="chip gy">{lesson.topic}</span>}
          {!lesson.mine && <span className="chip gy">Được chia sẻ</span>}
        </div>
        <h1>
          {lesson.title}
          {lesson.titleJa && <small lang="ja">{lesson.titleJa}</small>}
        </h1>
        <div className={styles.stats}>
          <Stat value={`${known}/${lesson.vocab.length}`} label="Từ đã thuộc" />
          <Stat value={kanjiBest == null ? "–" : `${kanjiBest}%`} label="Điểm cao Kanji" />
          <Stat value={grammarBest == null ? "–" : `${grammarBest}%`} label="Điểm cao ngữ pháp" />
          <Stat value={`${doneTrans}/${lesson.trans.length}`} label="Câu đã dịch" />
        </div>
        {!preview && (
        <div className={styles.row}>
          <select
            className="inp"
            aria-label="Trạng thái bài học"
            value={status}
            onChange={(e) => {
              const s = e.target.value as LessonStatus;
              setStatus(s);
              save(setStatusAction(lesson.id, s));
            }}
          >
            {Object.entries(STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {lesson.mine && (
            <Link className="btn gh" href={`/lessons/${lesson.id}/edit`}>
              Sửa bài
            </Link>
          )}
          {canShare && (
            <button type="button" className="btn gh" aria-expanded={sharing} onClick={() => setSharing((v) => !v)}>
              Chia sẻ{lesson.sharedWith.length > 0 && ` (${lesson.sharedWith.length})`}
            </button>
          )}
          <CopyJsonButton lesson={lesson} />
          {lesson.mine && <DeleteButton lessonId={lesson.id} shared={lesson.sharedWith.length > 0} />}
          {lesson.source && (
            <small className={styles.src} lang="ja">
              {lesson.source}
            </small>
          )}
        </div>
        )}
        {canShare && sharing && <SharePanel lessonId={lesson.id} usernames={lesson.sharedWith} />}
      </section>

      <nav className={styles.tabs} role="tablist" aria-label="Phần học">
        {TABS.map(([k, vi, ja]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={`${styles.tab} ${tab === k ? styles.on : ""}`}
            onClick={() => openTab(k)}
          >
            {vi}
            <span lang="ja">{ja}</span>
          </button>
        ))}
      </nav>

      <section className={styles.panel} role="tabpanel" key={tab}>
        {tab === "vocab" && <VocabTab vocab={lesson.vocab} />}
        {tab === "flash" && <FlashcardTab vocab={lesson.vocab} state={vocabState} onMark={markVocab} />}
        {tab === "kquiz" && <KanjiQuizTab vocab={lesson.vocab} best={kanjiBest} onFinish={(p) => finishQuiz("kanji", p)} />}
        {tab === "grammar" && <GrammarTab grammar={lesson.grammar} />}
        {tab === "gquiz" && <GrammarQuizTab items={lesson.gquiz} best={grammarBest} onFinish={(p) => finishQuiz("grammar", p)} />}
        {tab === "trans" && <TranslateTab items={lesson.trans} answers={answers} onCheck={checkTranslation} />}
      </section>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className={styles.stat}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** Copies the lesson in the import format (same as the prototype's JSON). */
function CopyJsonButton({ lesson }: { lesson: FullLesson }) {
  const toast = useToast();
  async function copy() {
    const data = {
      no: lesson.no,
      title: lesson.title,
      titleJa: lesson.titleJa,
      level: lesson.level,
      topic: lesson.topic,
      source: lesson.source,
      vocab: lesson.vocab.map(omitId),
      grammar: lesson.grammar.map(omitId),
      gquiz: lesson.gquiz.map(omitId),
      trans: lesson.trans.map(omitId),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      toast("Đã copy JSON của bài");
    } catch {
      toast("Trình duyệt không cho copy. Hãy thử lại.");
    }
  }
  return (
    <button type="button" className="btn gh" onClick={copy}>
      Copy JSON bài này
    </button>
  );
}

function SharePanel({ lessonId, usernames }: { lessonId: string; usernames: string[] }) {
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [pending, startTransition] = useTransition();

  const change = (name: string, shared: boolean) =>
    startTransition(async () => {
      const error = await setShareAction(lessonId, name, shared).catch(() => "Chưa lưu được. Hãy thử lại.");
      toast(error ?? (shared ? `Đã chia sẻ cho ${name}` : `Đã ngừng chia sẻ cho ${name}`));
      if (!error && shared) setUsername("");
    });

  return (
    <form
      className={styles.row}
      onSubmit={(e) => {
        e.preventDefault();
        change(username.trim().toLowerCase(), true);
      }}
    >
      <input
        className="inp"
        aria-label="Tên đăng nhập của người nhận"
        placeholder="Tên đăng nhập"
        required
        minLength={3}
        maxLength={30}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <button className="btn pk" disabled={pending}>
        {pending ? "Đang lưu…" : "Chia sẻ cho người này"}
      </button>
      {usernames.map((u) => (
        <button key={u} type="button" className="btn gh" disabled={pending} aria-label={`Ngừng chia sẻ cho ${u}`} onClick={() => change(u, false)}>
          @{u} ✕
        </button>
      ))}
    </form>
  );
}

/** Two-step delete, as in the prototype. */
function DeleteButton({ lessonId, shared }: { lessonId: string; shared: boolean }) {
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className={`btn gh ${sure ? styles.danger : ""}`}
      disabled={pending}
      onClick={() => {
        if (!sure) return setSure(true);
        startTransition(async () => {
          const r = await deleteLessonAction(lessonId); // redirects on success
          if (!r?.ok) toast("Không xoá được bài này");
        });
      }}
      onBlur={() => setSure(false)}
    >
      {pending ? "Đang xoá…" : sure ? shared ? "Bấm lần nữa để xoá, kể cả với người được chia sẻ" : "Bấm lần nữa để xoá" : "Xoá bài"}
    </button>
  );
}
