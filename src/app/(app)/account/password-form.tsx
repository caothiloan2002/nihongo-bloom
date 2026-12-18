"use client";

import { useActionState } from "react";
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
          <input className="inp" name="current" type="password" required maxLength={128} autoComplete="current-password" />
        </label>
        <span />
        <label>
          <span>Mật khẩu mới (≥ 8 ký tự)</span>
          <input className="inp" name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </label>
        <label>
          <span>Nhập lại mật khẩu mới</span>
          <input className="inp" name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </label>
      </div>
      {state && (
        <p className={state.ok ? styles.ok : styles.err} role="status">
          {state.ok ? state.message : state.error}
        </p>
      )}
      <div className={styles.actions}>
        <button className="btn pk" disabled={pending}>
          {pending ? "Đang lưu…" : "Đổi mật khẩu"}
        </button>
      </div>
    </form>
  );
}
