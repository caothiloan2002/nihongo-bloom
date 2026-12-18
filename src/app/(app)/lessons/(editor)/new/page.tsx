import { Suspense } from "react";
import { LessonEditor } from "@/components/editor/LessonEditor";
import { getDraft } from "@/db/queries/drafts";
import { requireUser } from "@/lib/session";
import styles from "../../../app.module.css";

export const metadata = { title: "Thêm bài học · Học tiếng Nhật theo bài" };

export default function NewLessonPage() {
  return (
    <Suspense fallback={<p className={styles.empty}>Đang mở trình soạn bài…</p>}>
      <NewLesson />
    </Suspense>
  );
}

async function NewLesson() {
  const user = await requireUser();
  const draft = await getDraft(user.id, null);
  return (
    <LessonEditor
      lessonId={null}
      initial={null}
      draft={draft && { data: draft.data, savedAt: draft.updatedAt.toISOString() }}
    />
  );
}
