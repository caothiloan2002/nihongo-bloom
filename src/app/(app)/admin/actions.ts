"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAccount, getAccount, setDisabled, setPassword, setRole, usernameTaken } from "@/db/queries/accounts";
import { bootstrapUsername, displayNameSchema, passwordSchema, roleSchema, usernameSchema } from "@/lib/accounts";
import { requireAdmin } from "@/lib/session";

export type AdminResult = { ok: true; message: string } | { ok: false; error: string };

const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
const userId = z.string().min(1).max(64);

/**
 * Checks shared by every action on an existing account: it must exist, it cannot be the
 * ADMIN_USERNAME account, and an admin cannot lock or demote themselves.
 */
async function target(id: string, meId: string, { allowSelf = false } = {}) {
  const acc = await getAccount(id);
  if (!acc) return { ok: false, error: "Không tìm thấy tài khoản." } as const;
  if (acc.username && acc.username === bootstrapUsername()) {
    return { ok: false, error: "Đây là admin gốc (ADMIN_USERNAME), không đổi được ở đây." } as const;
  }
  if (!allowSelf && acc.id === meId) return { ok: false, error: "Bạn không thể tự khoá hoặc hạ quyền chính mình." } as const;
  return { ok: true, acc } as const;
}

export async function createAccountAction(_prev: AdminResult | null, form: FormData): Promise<AdminResult> {
  await requireAdmin();
  const input = z
    .object({ username: usernameSchema, name: displayNameSchema, password: passwordSchema, role: roleSchema })
    .safeParse({
      username: form.get("username"),
      name: form.get("name"),
      password: form.get("password"),
      role: form.get("role"),
    });
  if (!input.success) return { ok: false, error: firstError(input.error) };
  if (await usernameTaken(input.data.username)) return { ok: false, error: "Tên đăng nhập này đã có người dùng." };
  await createAccount(input.data);
  refresh();
  return { ok: true, message: `Đã tạo tài khoản “${input.data.username}”. Gửi tên đăng nhập và mật khẩu cho người đó.` };
}

export async function resetPasswordAction(id: string, password: string): Promise<AdminResult> {
  const me = await requireAdmin();
  const input = z.object({ id: userId, password: passwordSchema }).safeParse({ id, password });
  if (!input.success) return { ok: false, error: firstError(input.error) };
  // Admins may reset anyone's password except the env admin's; their own goes through /account.
  const t = await target(input.data.id, me.id, { allowSelf: true });
  if (!t.ok) return t;
  await setPassword(t.acc.id, input.data.password, t.acc.id === me.id ? me.sessionId : undefined);
  refresh();
  return { ok: true, message: `Đã đặt mật khẩu mới cho “${t.acc.username}”. Người đó đã bị đăng xuất.` };
}

export async function setRoleAction(id: string, role: string): Promise<AdminResult> {
  const me = await requireAdmin();
  const input = z.object({ id: userId, role: roleSchema }).safeParse({ id, role });
  if (!input.success) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const t = await target(input.data.id, me.id);
  if (!t.ok) return t;
  await setRole(t.acc.id, input.data.role);
  refresh();
  return { ok: true, message: "Đã đổi quyền." };
}

export async function setDisabledAction(id: string, disabled: boolean): Promise<AdminResult> {
  const me = await requireAdmin();
  const input = z.object({ id: userId, disabled: z.boolean() }).safeParse({ id, disabled });
  if (!input.success) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const t = await target(input.data.id, me.id);
  if (!t.ok) return t;
  await setDisabled(t.acc.id, input.data.disabled);
  refresh();
  return {
    ok: true,
    message: input.data.disabled ? `Đã khoá “${t.acc.username}” trong 1 tiếng và đăng xuất người đó.` : `Đã mở khoá “${t.acc.username}”.`,
  };
}
