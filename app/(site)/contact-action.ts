"use server";
/* Contact form → email via the Resend REST API (no SDK dependency).
 * Env (server only): RESEND_API_KEY (required), CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL (optional).
 * Returns codes only; the client translates them. */
import { headers } from "next/headers";

export type ContactInput = { name: string; email: string; subject: string; message: string; website?: string; lang?: "tr" | "en" };
export type ContactResult = { ok: true } | { ok: false; code: "not-configured" | "invalid" | "rate-limited" | "send-failed" };

const MAX = { name: 80, email: 254, subject: 120, message: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_TO = "serdarkerez.61@gmail.com";
const DEFAULT_FROM = "SerdarOS 96 <onboarding@resend.dev>";

/* Best-effort per-instance limit: 3 messages / 10 min per IP. */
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

export async function sendContactMessage(input: ContactInput): Promise<ContactResult> {
  // Honeypot: bots fill the hidden "website" field. Pretend success.
  if (input?.website) return { ok: true };

  const name = oneLine(String(input?.name ?? "")).slice(0, MAX.name);
  const email = oneLine(String(input?.email ?? "")).slice(0, MAX.email);
  const subject = oneLine(String(input?.subject ?? "")).slice(0, MAX.subject);
  const message = String(input?.message ?? "").trim().slice(0, MAX.message);
  if (!name || !EMAIL_RE.test(email) || !message) return { ok: false, code: "invalid" };

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, code: "not-configured" };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  if (rateLimited(ip)) return { ok: false, code: "rate-limited" };

  const to = process.env.CONTACT_TO_EMAIL || DEFAULT_TO;
  const from = process.env.CONTACT_FROM_EMAIL || DEFAULT_FROM;
  const title = "[SerdarOS 96] " + (subject || "Yeni mesaj") + " — " + name;
  const text = `${message}\n\n— ${name} <${email}>\nDil: ${input?.lang === "en" ? "EN" : "TR"}\n(SerdarOS 96 iletişim formu)`;
  const html =
    `<div style="font-family:Tahoma,Verdana,sans-serif;font-size:14px;color:#1d3324">` +
    `<p style="white-space:pre-wrap">${esc(message)}</p><hr style="border:0;border-top:1px solid #a9b994">` +
    `<p><strong>${esc(name)}</strong> &lt;<a href="mailto:${esc(email)}">${esc(email)}</a>&gt;<br>` +
    `<small>SerdarOS 96 iletişim formu · ${input?.lang === "en" ? "EN" : "TR"}</small></p></div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], reply_to: email, subject: title, text, html }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[contact] Resend error", res.status, await res.text().catch(() => ""));
      return { ok: false, code: "send-failed" };
    }
    return { ok: true };
  } catch (e) {
    console.error("[contact] Resend request failed", e);
    return { ok: false, code: "send-failed" };
  }
}
