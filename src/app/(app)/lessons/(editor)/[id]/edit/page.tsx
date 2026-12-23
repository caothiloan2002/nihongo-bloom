import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LessonEditor } from "@/components/editor/LessonEditor";
import { getDraft } from "@/db/queries/drafts";
import { getLesson } from "@/db/queries/lessons";
import { fromLesson } from "@/lib/editor-model";
import { requireUser } from "@/lib/session";
import styles from "../../../../app.module.css";

export const metadata = { title: "Sửa bài học · Học tiếng Nhật theo bài" };

export default function EditLessonPage({ params }: PageProps<"/lessons/[id]/edit">) {
  return (
    <Suspense fallback={<p className={styles.empty}>Đang mở trình soạn bài…</p>}>
      <EditLesson params={params} />
    </Suspense>
  );
}

async function EditLesson({ params }: Pick<PageProps<"/lessons/[id]/edit">, "params">) {
  const user = await requireUser();
  const { id } = await params;
  const lesson = await getLesson(user.id, id);
  if (!lesson?.mine) notFound(); // shared lessons are read-only for everyone but the owner
  const draft = await getDraft(user.id, lesson.id);
  return (
    <LessonEditor
      key={lesson.id}
      lessonId={lesson.id}
      initial={fromLesson(lesson)}
      draft={draft && { data: draft.data, savedAt: draft.updatedAt.toISOString() }}
    />
  );
}
