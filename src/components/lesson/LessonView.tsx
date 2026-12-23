"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Activity, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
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
import { Menu } from "../Menu";
import { FlashcardTab } from "./FlashcardTab";
import { GrammarQuizTab } from "./GrammarQuizTab";
import { GrammarTab } from "./GrammarTab";
import { KanjiQuizTab } from "./KanjiQuizTab";
import { Progress, ToastProvider, useToast } from "./shared";
import { TranslateTab } from "./TranslateTab";
import { VocabTab } from "./VocabTab";
import styles from "./lesson.module.css";

const TABS = [
  ["vocab", "Từ vựng"],
  ["flash", "Flashcard"],
  ["kquiz", "Quiz Kanji"],
  ["grammar", "Ngữ pháp"],
  ["gquiz", "Quiz ngữ pháp"],
  ["trans", "Luyện dịch"],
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
  const router = useRouter();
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

  // On phones the tab strip scrolls sideways: bring the open tab into view.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-selected=true]");
    if (el) strip.current!.scrollTo({ left: el.offsetLeft - (strip.current!.clientWidth - el.offsetWidth) / 2 });
  }, [tab]);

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

  const pct = (best: number | null) => (best == null ? "" : ` ${best}%`);
  const panels: Record<TabKey, { sub: string; body: React.ReactNode }> = {
    vocab: { sub: `単語 ${lesson.vocab.length}`, body: <VocabTab vocab={lesson.vocab} /> },
    flash: {
      sub: `カード ${known}/${lesson.vocab.length}`,
      body: <FlashcardTab vocab={lesson.vocab} state={vocabState} onMark={markVocab} />,
    },
    kquiz: {
      sub: `漢字${pct(kanjiBest)}`,
      body: (
        <KanjiQuizTab
          vocab={lesson.vocab}
          best={kanjiBest}
          onFinish={(p) => finishQuiz("kanji", p)}
          onWrong={(id) => markVocab(id, "review")}
        />
      ),
    },
    grammar: { sub: `文法 ${lesson.grammar.length}`, body: <GrammarTab grammar={lesson.grammar} /> },
    gquiz: {
      sub: `文法テスト${pct(grammarBest)}`,
      body: <GrammarQuizTab items={lesson.gquiz} best={grammarBest} onFinish={(p) => finishQuiz("grammar", p)} />,
    },
    trans: {
      sub: `翻訳 ${doneTrans}/${lesson.trans.length}`,
      body: <TranslateTab items={lesson.trans} answers={answers} onCheck={checkTranslation} />,
    },
  };

  // The big header is for arriving at a lesson; while practising it shrinks so the exercise is near the top.
  const full = preview || tab === "vocab";
  const about = (
    <p className={styles.about}>
      {[lesson.level, lesson.topic].filter(Boolean).join(". ")}
      {lesson.source && (
        <>
          . <span lang="ja">{lesson.source}</span>
        </>
      )}
      {!lesson.mine && ". Bài được chia sẻ cho bạn"}
    </p>
  );
  const main = !preview && (
    <>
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
        <button
          type="button"
          className="btn gh"
          data-close
          aria-expanded={sharing}
          onClick={() => {
            if (!sharing) router.refresh(); // the others may have studied since this page was opened
            setSharing(!sharing);
          }}
        >
          Chia sẻ{lesson.sharedWith.length > 0 && ` (${lesson.sharedWith.length})`}
        </button>
      )}
    </>
  );

  return (
    <div className={styles.lesson}>
      <section className={`${styles.lh} ${full ? styles.full : ""} ${preview ? styles.preview : ""}`}>
        <i className={`cell ${styles.mark}`} aria-hidden="true">
          {(lesson.titleJa || lesson.title).slice(0, 1)}
        </i>
        <div className={styles.title}>
          <h1>
            {lesson.title} {lesson.titleJa && <span lang="ja">{lesson.titleJa}</span>}
          </h1>
          {full && about}
        </div>
        {!preview && (
          <div className={styles.tools}>
            {full && <div className={styles.direct}>{main}</div>}
            <Menu
              label="Thêm thao tác với bài này"
              icon={
                <svg viewBox="0 0 24 24" className={styles.dots} aria-hidden="true">
                  <path d="M5 12h.01M12 12h.01M19 12h.01" />
                </svg>
              }
            >
              {/* What the big header shows directly on wide screens. */}
              <div className={styles.inMenu}>
                {about}
                {main}
              </div>
              <CopyJsonButton lesson={lesson} />
              {lesson.mine && <DeleteButton lessonId={lesson.id} shared={lesson.sharedWith.length > 0} />}
            </Menu>
          </div>
        )}
      </section>

      {canShare && sharing && (
        <SharePanel lesson={lesson} onClose={() => setSharing(false)} />
      )}

      <nav className={styles.tabs} role="tablist" aria-label="Phần học" ref={strip}>
        {TABS.map(([k, vi]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={styles.tab} onClick={() => openTab(k)}>
            {vi}
            <span lang="ja">{panels[k].sub}</span>
          </button>
        ))}
      </nav>

      {/* Hidden tabs stay mounted, so a half-typed translation or a quiz in progress survives switching tabs. */}
      {TABS.map(([k, vi]) => (
        <Activity key={k} mode={tab === k ? "visible" : "hidden"}>
          <section className={styles.panel} role="tabpanel" aria-label={vi}>
            {panels[k].body}
          </section>
        </Activity>
      ))}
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
    <button type="button" className="btn gh" data-close onClick={copy}>
      Copy JSON
    </button>
  );
}

const when = (d: Date) => d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

const Fact = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

/** Shares the lesson by username, and shows everyone it is shared with and their progress. */
function SharePanel({ lesson, onClose }: { lesson: FullLesson; onClose: () => void }) {
  const toast = useToast();
  const people = lesson.sharedWith;
  const [username, setUsername] = useState("");
  const [pending, startTransition] = useTransition();

  const change = (name: string, shared: boolean) =>
    startTransition(async () => {
      const error = await setShareAction(lesson.id, name, shared).catch(() => "Chưa lưu được. Hãy thử lại.");
      toast(error ?? (shared ? `Đã chia sẻ cho ${name}` : `Đã ngừng chia sẻ cho ${name}`));
      if (!error && shared) setUsername("");
    });

  return (
    <section className={styles.share} aria-label="Chia sẻ bài học">
      <div className={styles.ph}>
        <h2>{people.length ? `Đang chia sẻ cho ${people.length} người` : "Chia sẻ bài học"}</h2>
        <button type="button" className={styles.link} onClick={onClose}>
          Đóng
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          change(username.trim().toLowerCase(), true);
        }}
      >
        <input
          autoFocus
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
        <button className="btn bl" disabled={pending}>
          {pending ? "Đang lưu…" : "Chia sẻ cho người này"}
        </button>
      </form>
      {people.length > 0 && (
        <ul className={styles.people}>
          {people.map((p) => (
            <li key={p.username}>
              <div className={styles.who}>
                <b>{p.name}</b>
                <span className={styles.info}>
                  @{p.username}. {p.studiedAt ? `${STATUS[p.status]}, học gần nhất ${when(p.studiedAt)}` : "Chưa học"}
                </span>
              </div>
              <button
                type="button"
                className={styles.link}
                disabled={pending}
                aria-label={`Ngừng chia sẻ cho ${p.username}`}
                onClick={() => change(p.username, false)}
              >
                Ngừng chia sẻ
              </button>
              <Progress known={p.known} review={p.review} total={lesson.vocab.length} />
              <dl>
                <Fact label="Từ đã thuộc" value={`${p.known}/${lesson.vocab.length}`} />
                <Fact label="Cần ôn lại" value={p.review} />
                <Fact label="Quiz Kanji" value={p.kanjiBest == null ? "Chưa làm" : `${p.kanjiBest}%`} />
                <Fact label="Quiz ngữ pháp" value={p.grammarBest == null ? "Chưa làm" : `${p.grammarBest}%`} />
                <Fact label="Câu đã dịch" value={`${p.translated}/${lesson.trans.length}`} />
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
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
