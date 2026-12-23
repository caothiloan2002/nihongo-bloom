import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LessonView } from "@/components/lesson/LessonView";
import { getLesson } from "@/db/queries/lessons";
import { requireUser } from "@/lib/session";
import styles from "../../../app.module.css";

export default function LessonPage({ params }: PageProps<"/lessons/[id]">) {
  return (
    <Suspense fallback={<p className={styles.empty}>Đang tải bài học…</p>}>
      <Lesson params={params} />
    </Suspense>
  );
}

async function Lesson({ params }: Pick<PageProps<"/lessons/[id]">, "params">) {
  const user = await requireUser();
  const { id } = await params;
  // Only returns the user's own or shared lessons; anything else is a 404.
  const lesson = await getLesson(user.id, id);
  if (!lesson) notFound();
  return <LessonView key={lesson.id} lesson={lesson} canShare={lesson.mine && user.role === "admin"} />;
}
