"use client";

import { useState } from "react";

/** Password field with a show/hide button. Takes any <input> prop except `type`. */
export function PasswordInput({
  defaultShown = false,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "className"> & { defaultShown?: boolean }) {
  const [shown, setShown] = useState(defaultShown);
  return (
    <span className="pw">
      <input {...props} className="inp" type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        title={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </span>
  );
}
