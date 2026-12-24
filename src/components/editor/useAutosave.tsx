"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./editor.module.css";

type DraftState = "idle" | "saving" | "saved" | "error";

export const time = (iso: string) => new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

/** Autosaves an editor's draft ~1 s after the last change, and warns before closing the tab with unsaved changes. */
export function useAutosave<T>(
  lessonId: string | null,
  data: T,
  dirty: boolean,
  action: (lessonId: string | null, data: T) => Promise<{ ok: boolean }>,
  draftSavedAt: string | null,
) {
  const [draftState, setDraftState] = useState<DraftState>("idle");
  const [savedAt, setSavedAt] = useState(draftSavedAt);
  const leaving = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      if (leaving.current) return; // the lesson itself is being saved: a late draft would come back next time
      setDraftState("saving");
      action(lessonId, data)
        .then((r) => {
          setDraftState(r.ok ? "saved" : "error");
          if (r.ok) setSavedAt(new Date().toISOString());
        })
        .catch(() => setDraftState("error"));
    }, 1000);
    return () => clearTimeout(t);
  }, [data, dirty, lessonId, action]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  return {
    draftState,
    savedAt,
    /** Set while the lesson is being saved, which ends in a redirect. */
    setLeaving: (v: boolean) => {
      leaving.current = v;
    },
    reset: () => {
      setSavedAt(null);
      setDraftState("idle");
    },
  };
}

/** Left part of the editor's footer: what is saved and what still blocks saving. */
export function SaveState({
  draftState,
  savedAt,
  dirty,
  untouched,
  issues,
}: {
  draftState: DraftState;
  savedAt: string | null;
  dirty: boolean;
  untouched: boolean;
  issues: number;
}) {
  return (
    <span className={`${styles.saveState} ${draftState === "error" ? styles.err : ""}`} aria-live="polite">
      {draftState === "saving"
        ? "Đang lưu nháp…"
        : draftState === "error"
          ? "Chưa lưu được nháp (mất kết nối?)"
          : savedAt && dirty
            ? `Đã lưu nháp lúc ${time(savedAt)}`
            : untouched
              ? "Chưa có gì để lưu"
              : issues
                ? `Còn ${issues} lỗi cần sửa`
                : "Sẵn sàng lưu"}
    </span>
  );
}
