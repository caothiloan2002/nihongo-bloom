import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { latestLessonId } from "@/db/queries/lessons";
import { requireUser } from "@/lib/session";
import styles from "./app.module.css";

/** Opens the lesson studied most recently (or the first one). */
export default function HomePage() {
  return (
    <main className={styles.narrow}>
      <Suspense fallback={<p className={styles.empty}>Đang mở bài học…</p>}>
        <OpenLatest />
      </Suspense>
    </main>
  );
}

async function OpenLatest() {
  const user = await requireUser();
  const id = await latestLessonId(user.id);
  if (id) redirect(`/lessons/${id}`);
  return (
    <div className={styles.empty}>
      <p>Chưa có bài học nào.</p>
      <Link className="btn bl" href="/lessons/new">
        + Thêm bài học đầu tiên
      </Link>
    </div>
  );
}
