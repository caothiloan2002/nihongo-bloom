import { Suspense } from "react";
import { Sidebar } from "@/components/lesson/Sidebar";
import { listLessons } from "@/db/queries/lessons";
import { requireUser } from "@/lib/session";
import styles from "../app.module.css";
import { StudyFrame } from "./study-frame";

export default function LessonsLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudyFrame
      sidebar={
        <Suspense fallback={<div className={styles.sideSkeleton} aria-hidden="true" />}>
          <LessonSidebar />
        </Suspense>
      }
    >
      {children}
    </StudyFrame>
  );
}

async function LessonSidebar() {
  const user = await requireUser();
  return <Sidebar lessons={await listLessons(user.id)} />;
}
