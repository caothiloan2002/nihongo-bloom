"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./login.module.css";

export function LoginCard() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(form: FormData) {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.username({
      username: String(form.get("username") ?? "").trim().toLowerCase(),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      setError(
        error.status === 429
          ? "Thử sai quá nhiều lần. Hãy đợi 15 phút rồi thử lại."
          : error.status === 403
            ? "Tài khoản này đang bị khoá. Hãy liên hệ admin."
            : "Sai tên đăng nhập hoặc mật khẩu.",
      );
      setPending(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form action={signIn} className={styles.form}>
      <label>
        <span>Tên đăng nhập</span>
        <input
          className="inp"
          name="username"
          required
          minLength={3}
          maxLength={30}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <label>
        <span>Mật khẩu</span>
        <input className="inp" name="password" type="password" required maxLength={128} autoComplete="current-password" />
      </label>
      {error && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}
      <button className={styles.submit} disabled={pending}>
        {pending ? "Đang kiểm tra…" : "Vào học"}
      </button>
      <p className={styles.note}>Chưa có tài khoản? Nhờ admin tạo cho bạn.</p>
    </form>
  );
}
