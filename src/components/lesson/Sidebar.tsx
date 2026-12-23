"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { fold } from "@/lib/text";
import styles from "./sidebar.module.css";

export type SidebarLesson = {
  id: string;
  no: number;
  title: string;
  titleJa: string;
  level: string;
  topic: string;
  status: "new" | "doing" | "done" | null;
  words: number | null;
  known: number | null;
};

const STATUS = { new: "Chưa học", doing: "Đang học", done: "Đã hoàn thành" } as const;
const RANK: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
const FILTERS_FROM = 9; // the status/level filters only help once the list is long

const progress = (l: SidebarLesson) =>
  STATUS[l.status ?? "new"] + (l.known ? `, thuộc ${l.known}/${l.words} từ` : "");

const KEY = "nn-list-open";
const EVENT = "nn-list";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

/**
 * Lesson list. On wide screens it is a narrow column of lesson numbers until expanded (remembered per
 * browser), so the lesson gets the room. On phones it opens from the current lesson's title.
 */
export function Sidebar({ lessons }: { lessons: SidebarLesson[] }) {
  const { id } = useParams<{ id?: string }>();
  const wide = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) === "1", () => false);
  const [open, setOpen] = useState(false); // phones only
  const [q, setQ] = useState("");
  const [fs, setFs] = useState("all");
  const [fl, setFl] = useState("all");

  const showWide = (on: boolean) => {
    localStorage.setItem(KEY, on ? "1" : "0");
    window.dispatchEvent(new Event(EVENT));
  };

  const current = lessons.find((l) => l.id === id);
  const levels = [...new Set(lessons.map((l) => l.level))].sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0));
  const query = fold(q.trim());
  const shown = lessons.filter(
    (l) =>
      (!query || fold([l.title, l.titleJa, l.topic, `bài ${l.no}`].join(" ")).includes(query)) &&
      (fs === "all" || (l.status ?? "new") === fs) &&
      (fl === "all" || l.level === fl),
  );

  return (
    <>
      <button type="button" className={styles.switch} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i className="cell" aria-hidden="true">
          {current?.titleJa.slice(0, 1) || current?.no || "本"}
        </i>
        <span>
          <b>{current?.title ?? "Chọn bài học"}</b>
          {current && <small>Bài {current.no}, đổi bài khác</small>}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={open ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
        </svg>
      </button>

      {!wide && (
        <nav className={styles.rail} aria-label="Danh sách bài học">
          <button type="button" aria-expanded={false} aria-label="Mở danh sách bài học" title="Mở danh sách bài học" onClick={() => showWide(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
            </svg>
          </button>
          {lessons.map((l) => (
            <Link
              key={l.id}
              href={`/lessons/${l.id}`}
              className={l.id === id ? styles.on : ""}
              aria-current={l.id === id ? "page" : undefined}
              aria-label={`Bài ${l.no}: ${l.title}. ${progress(l)}`}
              title={`${l.title}\n${progress(l)}`}
            >
              {l.no}
              {/* A shared lesson can have the same number as one of your own. */}
              {l.titleJa && <small lang="ja">{l.titleJa.slice(0, 1)}</small>}
            </Link>
          ))}
        </nav>
      )}

      <aside className={`${styles.side} ${wide ? styles.wide : ""} ${open ? styles.open : ""}`} aria-label="Danh sách bài học">
        <div className={styles.head}>
          <h2>Bài học</h2>
          <button type="button" aria-expanded aria-label="Thu gọn danh sách bài học" title="Thu gọn" onClick={() => showWide(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
        </div>
        <input
          className="inp"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên bài, chủ đề…"
          aria-label="Tìm bài học"
        />
        {lessons.length >= FILTERS_FROM && (
          <div className={styles.fl}>
            <select className="inp" value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Lọc theo trạng thái">
              <option value="all">Tất cả</option>
              <option value="new">Chưa học</option>
              <option value="doing">Đang học</option>
              <option value="done">Hoàn thành</option>
            </select>
            <select className="inp" value={fl} onChange={(e) => setFl(e.target.value)} aria-label="Lọc theo cấp độ">
              <option value="all">Mọi cấp</option>
              {levels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        )}
        <nav className={styles.list} aria-label="Các bài">
          {shown.map((l) => (
            <Link
              key={l.id}
              href={`/lessons/${l.id}`}
              className={l.id === id ? styles.on : ""}
              aria-current={l.id === id ? "page" : undefined}
              onClick={() => {
                // Picking a lesson closes the list, so the lesson gets the room.
                setOpen(false);
                showWide(false);
              }}
            >
              <b className={styles.no}>{l.no}</b>
              <span>
                <b>{l.title}</b>
                {l.titleJa && <small lang="ja">{l.titleJa}</small>}
                <small className={styles.state}>{progress(l)}</small>
              </span>
            </Link>
          ))}
          {!shown.length && (
            <p className={styles.empty}>{lessons.length ? "Không có bài nào khớp." : "Chưa có bài học nào."}</p>
          )}
        </nav>
      </aside>
    </>
  );
}
