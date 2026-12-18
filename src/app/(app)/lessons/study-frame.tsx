"use client";

import { usePathname } from "next/navigation";
import styles from "../app.module.css";

const isEditor = (p: string) => p === "/lessons/new" || /^\/lessons\/[^/]+\/edit$/.test(p);

/** Lesson list + lesson while studying; the editor gets the full width instead. */
export function StudyFrame({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  if (isEditor(path)) return <main className={styles.editorPage}>{children}</main>;
  return (
    <div className={styles.study}>
      <div className={styles.sideCol}>{sidebar}</div>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
