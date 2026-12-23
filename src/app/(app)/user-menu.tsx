"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./app.module.css";

export function UserMenu({ name, username, isAdmin }: { name: string; username: string; isAdmin: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);

  // <details> only closes from its own summary; also close on an outside click, a followed link, or Escape.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = menu.current;
      const target = e.target as Element;
      if (el?.open && (!el.contains(target) || target.closest("a"))) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = menu.current;
      if (e.key !== "Escape" || !el?.open) return;
      el.open = false;
      el.querySelector("summary")?.focus();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function signOut() {
    setPending(true);
    // Deletes the session row on the server and clears the cookie.
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <details className={styles.menu} ref={menu}>
      <summary aria-label={`Tài khoản: ${name}`}>
        <span className={styles.initial}>{name.slice(0, 1).toUpperCase()}</span>
      </summary>
      <div className={styles.menuPanel}>
        <p>
          <b>{name}</b>
          <small>@{username}</small>
        </p>
        <Link className="btn gh" href="/account">
          Đổi mật khẩu
        </Link>
        {isAdmin && (
          <Link className="btn gh" href="/admin">
            Quản lý tài khoản
          </Link>
        )}
        <button className="btn gh" onClick={signOut} disabled={pending}>
          {pending ? "Đang đăng xuất…" : "Đăng xuất"}
        </button>
      </div>
    </details>
  );
}
