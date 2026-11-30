"use server";
/* Contact form → Supabase inbox (admin panel › Gelen kutusu) via the submit_contact_message() RPC.
 * Optional: if RESEND_API_KEY is set, also sends an email notification to CONTACT_TO_EMAIL.
 * The visitor's email app is never opened. Returns codes only; the client translates them. */
import { headers } from "next/headers";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type ContactInput = { name: string; email: string; subject: string; message: string; website?: string; lang?: "tr" | "en" };
export type ContactResult = { ok: true } | { ok: false; code: "not-configured" | "invalid" | "rate-limited" | "send-failed" };

const MAX = { name: 80, email: 254, subject: 120, message: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_TO = "serdarkerez.61@gmail.com";
const DEFAULT_FROM = "SerdarOS 96 <onboarding@resend.dev>";

/* Best-effort per-instance limit on top of the DB limit: 3 messages / 10 min per IP. */
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 3;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

type Msg = { name: string; email: string; subject: string; message: string; lang: "tr" | "en" };

async function saveToInbox(m: Msg): Promise<"ok" | "rate-limited" | "invalid" | "failed"> {
  const { error } = await createPublicClient().rpc("submit_contact_message", {
    p_name: m.name, p_email: m.email, p_subject: m.subject, p_message: m.message, p_lang: m.lang,
  });
  if (!error) return "ok";
  if (error.message?.includes("rate-limited")) return "rate-limited";
  if (error.message?.includes("invalid")) return "invalid";
  console.error("[contact] inbox insert failed", error.code, error.message);
  return "failed";
}

async function notifyByEmail(m: Msg, apiKey: string): Promise<boolean> {
  const to = process.env.CONTACT_TO_EMAIL || DEFAULT_TO;
  const from = process.env.CONTACT_FROM_EMAIL || DEFAULT_FROM;
  const title = "[SerdarOS 96] " + (m.subject || "Yeni mesaj") + " — " + m.name;
  const text = `${m.message}\n\n— ${m.name} <${m.email}>\nDil: ${m.lang.toUpperCase()}\n(SerdarOS 96 iletişim formu)`;
  const html =
    `<div style="font-family:Tahoma,Verdana,sans-serif;font-size:14px;color:#1d3324">` +
    `<p style="white-space:pre-wrap">${esc(m.message)}</p><hr style="border:0;border-top:1px solid #a9b994">` +
    `<p><strong>${esc(m.name)}</strong> &lt;<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>&gt;<br>` +
    `<small>SerdarOS 96 iletişim formu · ${m.lang.toUpperCase()}</small></p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], reply_to: m.email, subject: title, text, html }),
      cache: "no-store",
    });
    if (!res.ok) console.error("[contact] Resend error", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("[contact] Resend request failed", e);
    return false;
  }
}

export async function sendContactMessage(input: ContactInput): Promise<ContactResult> {
  // Honeypot: bots fill the hidden "website" field. Pretend success.
  if (input?.website) return { ok: true };

  const m: Msg = {
    name: oneLine(String(input?.name ?? "")).slice(0, MAX.name),
    email: oneLine(String(input?.email ?? "")).slice(0, MAX.email),
    subject: oneLine(String(input?.subject ?? "")).slice(0, MAX.subject),
    message: String(input?.message ?? "").trim().slice(0, MAX.message),
    lang: input?.lang === "en" ? "en" : "tr",
  };
  if (!m.name || !EMAIL_RE.test(m.email) || !m.message) return { ok: false, code: "invalid" };

  const hasDb = isSupabaseConfigured();
  const apiKey = process.env.RESEND_API_KEY;
  if (!hasDb && !apiKey) return { ok: false, code: "not-configured" };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  if (rateLimited(ip)) return { ok: false, code: "rate-limited" };

  let stored = false;
  if (hasDb) {
    const r = await saveToInbox(m);
    if (r === "rate-limited" || r === "invalid") return { ok: false, code: r };
    stored = r === "ok";
  }
  const mailed = apiKey ? await notifyByEmail(m, apiKey) : false;
  return stored || mailed ? { ok: true } : { ok: false, code: "send-failed" };
}
