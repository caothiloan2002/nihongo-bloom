"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Menu } from "@/components/Menu";
import { authClient } from "@/lib/auth-client";
import styles from "./app.module.css";

export function UserMenu({ name, username, isAdmin }: { name: string; username: string; isAdmin: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    // Deletes the session row on the server and clears the cookie.
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Menu label={`Tài khoản: ${name}`} icon={<span className={styles.initial}>{name.slice(0, 1).toUpperCase()}</span>}>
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
    </Menu>
  );
}
