"use server";
/* Admin inbox actions (contact form messages). checkAdmin() here + RLS (is_admin) in Postgres. */
import { createClient } from "@/lib/supabase/server";
import { checkAdmin } from "@/lib/admin/auth";

export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  lang: "tr" | "en";
  created_at: string;
  read_at: string | null;
};
export type InboxError = "auth-expired" | "forbidden" | "missing-table" | "db";
export type InboxResult<T> = { ok: true; data: T } | { ok: false; code: InboxError; detail?: string };

const COLS = "id, name, email, subject, message, lang, created_at, read_at";

async function gate(): Promise<InboxError | null> {
  const auth = await checkAdmin();
  if (auth.ok) return null;
  return auth.reason === "anon" ? "auth-expired" : "forbidden";
}

function dbError(error: { code?: string; message: string }): { ok: false; code: InboxError; detail?: string } {
  // 42P01 / PGRST205: table not created yet (supabase/messages.sql not run).
  if (error.code === "42P01" || error.code === "PGRST205") return { ok: false, code: "missing-table" };
  return { ok: false, code: "db", detail: error.message };
}

export async function listMessages(): Promise<InboxResult<ContactMessage[]>> {
  const denied = await gate();
  if (denied) return { ok: false, code: denied };
  const supabase = await createClient();
  const { data, error } = await supabase.from("contact_messages").select(COLS).order("created_at", { ascending: false }).limit(500);
  if (error) return dbError(error);
  return { ok: true, data: (data ?? []) as ContactMessage[] };
}

export async function setMessageRead(id: string, read: boolean): Promise<InboxResult<string | null>> {
  const denied = await gate();
  if (denied) return { ok: false, code: denied };
  const readAt = read ? new Date().toISOString() : null;
  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").update({ read_at: readAt }).eq("id", id);
  if (error) return dbError(error);
  return { ok: true, data: readAt };
}

export async function deleteMessage(id: string): Promise<InboxResult<null>> {
  const denied = await gate();
  if (denied) return { ok: false, code: denied };
  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").delete().eq("id", id);
  if (error) return dbError(error);
  return { ok: true, data: null };
}
