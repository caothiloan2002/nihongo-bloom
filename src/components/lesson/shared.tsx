"use client";

import { createContext, use, useCallback, useRef, useState } from "react";
import { speak } from "@/lib/speech";
import styles from "./lesson.module.css";

/* ---------- Toast ---------- */

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => use(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState("");
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string) => {
    setMessage(m);
    setOn(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 2600);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className={`${styles.toast} ${on ? styles.on : ""}`} role="status" aria-live="polite">
        {message}
      </div>
    </ToastContext>
  );
}

/* ---------- Speaker button ---------- */

export function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 5a10 10 0 0 1 0 14" />
    </svg>
  );
}

export function SpeakButton({ text, label = "Phát âm", small }: { text: string; label?: string; small?: boolean }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={`${styles.ico} ${small ? styles.sm : ""}`}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        if (!speak(text)) toast("Trình duyệt này chưa hỗ trợ phát âm tiếng Nhật");
      }}
    >
      <SpeakerIcon />
    </button>
  );
}

/* ---------- Progress bar & quiz result ---------- */

export function Bar({ pct }: { pct: number }) {
  return (
    <div className={styles.fcbar}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}
