"use client";

import { useActionState, useState, useTransition } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import {
  createAccountAction,
  resetPasswordAction,
  setDisabledAction,
  setRoleAction,
  type AdminResult,
} from "./actions";
import styles from "./admin.module.css";

type Row = {
  id: string;
  username: string;
  name: string;
  role: "admin" | "member";
  lockedUntil: string | null;
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

// Fixed zone: Vercel renders in UTC, which would not match the browser's text.
const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

/** A random, readable starter password the admin can hand out. */
function suggestPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const s = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

export function AccountManager({ meId, rows }: { meId: string; rows: Row[] }) {
  const [createState, createAction, creating] = useActionState(createAccountAction, null);
  const [rowResult, setRowResult] = useState<AdminResult | null>(null);
  const [password, setPassword] = useState("");
  const result = rowResult ?? createState;

  return (
    <div className={styles.grid}>
      <form action={createAction} className={styles.card} onSubmit={() => setRowResult(null)}>
        <h2>Tạo tài khoản</h2>
        <div className={styles.formGrid}>
          <label>
            <span>Tên đăng nhập</span>
            <input
              className="inp"
              name="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9_.]+"
              title="Chữ, số, dấu _ hoặc dấu chấm"
              autoComplete="off"
              placeholder="vd: loan.cao"
            />
          </label>
          <label>
            <span>Tên hiển thị</span>
            <input className="inp" name="name" required maxLength={60} autoComplete="off" placeholder="vd: Loan" />
          </label>
          <label>
            <span>Mật khẩu (≥ 8 ký tự)</span>
            <span className={styles.pwRow}>
              <PasswordInput
                defaultShown
                name="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" className="btn gh" onClick={() => setPassword(suggestPassword())}>
                Tạo ngẫu nhiên
              </button>
            </span>
          </label>
          <label>
            <span>Quyền</span>
            <select className="inp" name="role" defaultValue="member">
              <option value="member">Thành viên</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        </div>
        <div className={styles.actions}>
          <button className="btn bl" disabled={creating}>
            {creating ? "Đang tạo…" : "Tạo tài khoản"}
          </button>
        </div>
        <p className={styles.muted}>Tài khoản mới có sẵn 2 bài mẫu. Người dùng có thể tự đổi mật khẩu sau khi đăng nhập.</p>
      </form>

      {result && (
        <p className={result.ok ? styles.ok : styles.err} role="status">
          {result.ok ? result.message : result.error}
        </p>
      )}

      <section className={styles.card}>
        <h2>Tài khoản ({rows.length})</h2>
        <ul className={styles.list}>
          {rows.map((r) => (
            <AccountRow key={r.id} row={r} isMe={r.id === meId} onResult={setRowResult} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function AccountRow({ row, isMe, onResult }: { row: Row; isMe: boolean; onResult: (r: AdminResult) => void }) {
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newPw, setNewPw] = useState("");
  const fixed = row.locked || isMe;

  return (
    <li className={`${styles.item} ${row.lockedUntil ? styles.off : ""}`}>
      <span className={styles.initial}>{row.name.slice(0, 1).toUpperCase()}</span>
      <span className={styles.who}>
        <b>{row.name}</b>
        <small>
          @{row.username} · {row.lastLoginAt ? `Đăng nhập gần nhất: ${fmt(row.lastLoginAt)}` : "Chưa đăng nhập"}
        </small>
      </span>
      <span className={styles.badges}>
        {row.locked && <span className="chip gy" title="Đặt bằng ADMIN_USERNAME">Admin gốc</span>}
        {isMe && <span className="chip gy">Bạn</span>}
        {row.lockedUntil && <span className="chip pk">Khoá đến {fmt(row.lockedUntil)}</span>}
      </span>

      <div className={styles.actions}>
        {fixed ? (
          <span className={`chip ${row.role === "admin" ? "pk" : ""}`}>{row.role === "admin" ? "Admin" : "Thành viên"}</span>
        ) : (
          <select
            className="inp"
            aria-label={`Quyền của ${row.username}`}
            value={row.role}
            disabled={pending}
            onChange={(e) => {
              const role = e.target.value;
              start(async () => onResult(await setRoleAction(row.id, role)));
            }}
          >
            <option value="member">Thành viên</option>
            <option value="admin">Admin</option>
          </select>
        )}
        {!row.locked && !isMe && (
          <button type="button" className="btn gh" disabled={pending} onClick={() => setResetting((v) => !v)}>
            Đặt lại mật khẩu
          </button>
        )}
        {!fixed &&
          (row.lockedUntil ? (
            <button
              type="button"
              className="btn gh"
              disabled={pending}
              onClick={() => start(async () => onResult(await setDisabledAction(row.id, false)))}
            >
              Mở khoá
            </button>
          ) : (
            <button
              type="button"
              className={`btn gh ${sure ? styles.danger : ""}`}
              disabled={pending}
              onBlur={() => setSure(false)}
              onClick={() => {
                if (!sure) return setSure(true);
                start(async () => onResult(await setDisabledAction(row.id, true)));
              }}
            >
              {sure ? "Bấm lần nữa để khoá" : "Khoá 1 tiếng"}
            </button>
          ))}
      </div>

      {resetting && (
        <form
          className={styles.resetRow}
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await resetPasswordAction(row.id, newPw);
              onResult(r);
              if (r.ok) {
                setResetting(false);
                setNewPw("");
              }
            });
          }}
        >
          <PasswordInput
            defaultShown
            aria-label={`Mật khẩu mới cho ${row.username}`}
            placeholder="Mật khẩu mới (≥ 8 ký tự)"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
          />
          <button type="button" className="btn gh" onClick={() => setNewPw(suggestPassword())}>
            Tạo ngẫu nhiên
          </button>
          <button className="btn bl" disabled={pending}>
            Lưu
          </button>
        </form>
      )}
    </li>
  );
}
