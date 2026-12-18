"use server";

import { z } from "zod";
import { checkPassword, setPassword } from "@/db/queries/accounts";
import { passwordSchema } from "@/lib/accounts";
import { requireUser } from "@/lib/session";

export type PasswordResult = { ok: true; message: string } | { ok: false; error: string };

export async function changePasswordAction(_prev: PasswordResult | null, form: FormData): Promise<PasswordResult> {
  const me = await requireUser();
  const input = z
    .object({ current: z.string().min(1).max(128), password: passwordSchema, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "Hai mật khẩu mới không khớp.", path: ["confirm"] })
    .safeParse({ current: form.get("current"), password: form.get("password"), confirm: form.get("confirm") });
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
  if (!(await checkPassword(me.id, input.data.current))) return { ok: false, error: "Mật khẩu hiện tại không đúng." };
  await setPassword(me.id, input.data.password, me.sessionId);
  return { ok: true, message: "Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất." };
}
