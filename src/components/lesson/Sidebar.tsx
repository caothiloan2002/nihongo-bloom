"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import styles from "./sidebar.module.css";

export type SidebarLesson = {
  id: string;
  no: number;
  title: string;
  titleJa: string;
  level: string;
  topic: string;
  status: "new" | "doing" | "done" | null;
};

const STATUS = { new: "Chưa học", doing: "Đang học", done: "Đã hoàn thành" } as const;
const RANK: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };

export function Sidebar({ lessons }: { lessons: SidebarLesson[] }) {
  const params = useParams<{ id?: string }>();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [fs, setFs] = useState("all");
  const [fl, setFl] = useState("all");

  const levels = [...new Set(lessons.map((l) => l.level))].sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0));
  const query = q.trim().toLowerCase();
  const shown = lessons.filter(
    (l) =>
      (!query || [l.title, l.titleJa, l.topic, `bài ${l.no}`].join(" ").toLowerCase().includes(query)) &&
      (fs === "all" || (l.status ?? "new") === fs) &&
      (fl === "all" || l.level === fl),
  );

  return (
    <>
      <button type="button" className={`btn gh ${styles.menuBtn}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Danh sách bài
      </button>
      <aside className={`${styles.side} ${open ? styles.open : ""}`} aria-label="Danh sách bài học">
        <h2>Bài học</h2>
        <input
          className="inp"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên bài, chủ đề…"
          aria-label="Tìm bài học"
        />
        <div className={styles.fl}>
          <select className="inp" value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Lọc theo trạng thái">
            <option value="all">Mọi trạng thái</option>
            <option value="new">Chưa học</option>
            <option value="doing">Đang học</option>
            <option value="done">Đã hoàn thành</option>
          </select>
          <select className="inp" value={fl} onChange={(e) => setFl(e.target.value)} aria-label="Lọc theo cấp độ">
            <option value="all">Mọi cấp độ</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <nav className={styles.list}>
          {shown.length ? (
            shown.map((l) => {
              const status = l.status ?? "new";
              const on = l.id === params.id;
              return (
                <Link
                  key={l.id}
                  href={`/lessons/${l.id}`}
                  className={`${styles.li} ${on ? styles.on : ""}`}
                  aria-current={on ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span className={styles.no}>{l.no}</span>
                  <span className={styles.lt}>
                    <b>
                      Bài {l.no} · {l.title}
                    </b>
                    <small lang="ja">
                      {l.titleJa ? `${l.titleJa} · ` : ""}
                      {l.level}
                    </small>
                  </span>
                  <span className={`${styles.dot} ${styles[`s-${status}`] ?? ""}`} title={STATUS[status]}>
                    <span className="sr-only">{STATUS[status]}</span>
                  </span>
                </Link>
              );
            })
          ) : (
            <p className={styles.empty}>{lessons.length ? "Không có bài nào khớp bộ lọc." : "Chưa có bài học nào."}</p>
          )}
        </nav>
        <div className={styles.legend} aria-hidden="true">
          <span>
            <i className={styles.dot} />
            Chưa học
          </span>
          <span>
            <i className={`${styles.dot} ${styles["s-doing"]}`} />
            Đang học
          </span>
          <span>
            <i className={`${styles.dot} ${styles["s-done"]}`} />
            Hoàn thành
          </span>
        </div>
      </aside>
    </>
  );
}
