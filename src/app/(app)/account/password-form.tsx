"use client";

import { useActionState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import styles from "../admin/admin.module.css";
import { changePasswordAction } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className={styles.card}>
      <h2>Đổi mật khẩu</h2>
      <div className={styles.formGrid}>
        <label>
          <span>Mật khẩu hiện tại</span>
          <PasswordInput name="current" required maxLength={128} autoComplete="current-password" />
        </label>
        <span />
        <label>
          <span>Mật khẩu mới (≥ 8 ký tự)</span>
          <PasswordInput name="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </label>
        <label>
          <span>Nhập lại mật khẩu mới</span>
          <PasswordInput name="confirm" required minLength={8} maxLength={128} autoComplete="new-password" />
        </label>
      </div>
      {state && (
        <p className={state.ok ? styles.ok : styles.err} role="status">
          {state.ok ? state.message : state.error}
        </p>
      )}
      <div className={styles.actions}>
        <button className="btn bl" disabled={pending}>
          {pending ? "Đang lưu…" : "Đổi mật khẩu"}
        </button>
      </div>
    </form>
  );
}
