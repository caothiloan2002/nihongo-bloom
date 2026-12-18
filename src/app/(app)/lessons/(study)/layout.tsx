import { Suspense } from "react";
import { Sidebar } from "@/components/lesson/Sidebar";
import { listLessons } from "@/db/queries/lessons";
import { requireUser } from "@/lib/session";
import styles from "../../app.module.css";

/** Studying: lesson list on the left, the lesson on the right. */
export default function StudyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.study}>
      <div className={styles.sideCol}>
        <Suspense fallback={<div className={styles.sideSkeleton} aria-hidden="true" />}>
          <LessonSidebar />
        </Suspense>
      </div>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

async function LessonSidebar() {
  const user = await requireUser();
  return <Sidebar lessons={await listLessons(user.id)} />;
}
