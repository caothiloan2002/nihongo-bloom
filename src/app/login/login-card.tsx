"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import { authClient } from "@/lib/auth-client";
import styles from "./login.module.css";

export function LoginCard() {
  const router = useRouter();
  const [entering, setEntering] = useState(false);
  // useActionState has its own flag: setState(true) inside a form action only shows once the action ends.
  const [error, action, checking] = useActionState(signIn, null);
  const pending = checking || entering; // stays on until the next page replaces this one

  async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
    const { error } = await authClient.signIn
      .username({
        username: String(form.get("username") ?? "").trim().toLowerCase(),
        password: String(form.get("password") ?? ""),
      })
      .catch(() => ({ error: { status: 0, code: "NETWORK" } }));
    if (error) {
      return (
        error.status === 429
          ? "Thử sai quá nhiều lần. Hãy đợi 15 phút rồi thử lại."
          : [400, 401, 422].includes(error.status)
            ? "Sai tên đăng nhập hoặc mật khẩu."
            : error.code === "ACCOUNT_LOCKED"
              ? "Tài khoản này đang bị khoá tạm, sẽ tự mở trong vòng 1 tiếng. Cần gấp thì nhờ admin mở."
              : `Chưa đăng nhập được (lỗi ${error.code ?? error.status}). Mật khẩu của bạn chưa chắc đã sai, hãy thử lại sau ít phút.`
      );
    }
    setEntering(true);
    router.replace("/");
    router.refresh();
    return null;
  }

  return (
    <form action={action} className={styles.form}>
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
        <PasswordInput name="password" required maxLength={128} autoComplete="current-password" />
      </label>
      {error && !pending && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}
      <button className={styles.submit} disabled={pending} aria-busy={pending}>
        {pending && <span className={styles.spin} aria-hidden="true" />}
        {pending ? "Đang kiểm tra…" : "Vào học"}
      </button>
      <p className={styles.note}>Chưa có tài khoản? Nhờ admin tạo cho bạn.</p>
    </form>
  );
}
