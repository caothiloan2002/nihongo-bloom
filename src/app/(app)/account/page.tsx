import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import styles from "../admin/admin.module.css";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Tài khoản · Học tiếng Nhật theo bài" };

export default function AccountPage() {
  return (
    <main className={styles.wrap}>
      <h1>Tài khoản</h1>
      <Suspense fallback={<p className={styles.muted}>Đang tải…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const me = await requireUser();
  return (
    <div className={styles.grid}>
      <p className={styles.lead}>
        Đăng nhập với tên <b>@{me.username}</b> · {me.role === "admin" ? "Admin" : "Thành viên"}
      </p>
      <PasswordForm />
    </div>
  );
}
