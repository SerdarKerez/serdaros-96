"use client";
/* Admin inbox: contact form messages (newest first). Expand to read (marks as read), reply by email, delete. */
import { useState } from "react";
import { deleteMessage, listMessages, setMessageRead, type ContactMessage, type InboxError } from "@/app/admin/messages-actions";
import { useAdminLang, type T } from "./i18n";

export function inboxErrorText(code: InboxError, t: T, detail?: string): string {
  switch (code) {
    case "auth-expired": return t("Oturum süresi doldu, tekrar giriş yap.", "Session expired, please sign in again.");
    case "forbidden": return t("Yetkin yok.", "You are not allowed to do this.");
    case "missing-table": return t(
      "Mesaj tablosu yok. Supabase › SQL Editor'da supabase/messages.sql dosyasını bir kez çalıştır.",
      "The messages table is missing. Run supabase/messages.sql once in Supabase › SQL Editor.",
    );
    case "db": return t("Veritabanı hatası: ", "Database error: ") + (detail ?? "");
  }
}

type Props = {
  messages: ContactMessage[];
  setMessages: (fn: (m: ContactMessage[]) => ContactMessage[]) => void;
  error: string | null;
  setError: (e: string | null) => void;
  notify: (kind: "ok" | "error" | "info", text: (t: T) => string) => void;
};

export function Inbox({ messages, setMessages, error, setError, notify }: Props) {
  const { lang, t } = useAdminLang();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unread = messages.filter((m) => !m.read_at).length;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(lang === "tr" ? "tr-TR" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  async function refresh() {
    setBusy(true);
    const res = await listMessages().catch(() => null);
    setBusy(false);
    if (!res) return notify("error", (t) => t("Bağlantı hatası.", "Connection error."));
    if (!res.ok) return setError(inboxErrorText(res.code, t, res.detail));
    setError(null);
    setMessages(() => res.data);
  }

  async function markRead(m: ContactMessage, read: boolean) {
    const res = await setMessageRead(m.id, read).catch(() => null);
    if (res?.ok) setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, read_at: res.data } : x)));
    else if (res) notify("error", (t) => inboxErrorText(res.code, t, res.detail));
  }

  async function toggle(m: ContactMessage) {
    const next = open === m.id ? null : m.id;
    setOpen(next);
    if (next && !m.read_at) await markRead(m, true);
  }

  async function remove(m: ContactMessage) {
    if (!window.confirm(t(`"${m.name}" adlı kişinin mesajı kalıcı olarak silinsin mi?`, `Permanently delete the message from "${m.name}"?`))) return;
    const res = await deleteMessage(m.id).catch(() => null);
    if (res?.ok) {
      setMessages((ms) => ms.filter((x) => x.id !== m.id));
      notify("info", (t) => t("Mesaj silindi.", "Message deleted."));
    } else if (res) notify("error", (t) => inboxErrorText(res.code, t, res.detail));
  }

  return (
    <section className="adm-card">
      <div className="adm-card__head">
        <div>
          <h2 className="adm-card__title">{t("Gelen kutusu", "Inbox")}</h2>
          <p className="adm-card__desc">
            {t(`${messages.length} mesaj · ${unread} okunmamış`, `${messages.length} message${messages.length === 1 ? "" : "s"} · ${unread} unread`)}
          </p>
        </div>
        <div className="adm-card__actions">
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--small" onClick={() => void refresh()} disabled={busy}>
            {busy ? t("Yenileniyor…", "Refreshing…") : t("↻ Yenile", "↻ Refresh")}
          </button>
        </div>
      </div>
      <div className="adm-card__body">
        {error && <div className="adm-banner adm-banner--error" role="alert">{error}</div>}
        {!error && messages.length === 0 && (
          <p className="adm-muted">{t("Henüz mesaj yok. Sitedeki iletişim formundan gelenler burada görünür.", "No messages yet. Messages from the site's contact form appear here.")}</p>
        )}
        <ul className="adm-inbox">
          {messages.map((m) => {
            const isOpen = open === m.id;
            const replySubject = "Re: " + (m.subject || t("SerdarOS 96 mesajın", "Your SerdarOS 96 message"));
            return (
              <li key={m.id} className={"adm-inbox__item" + (m.read_at ? "" : " adm-inbox__item--unread")}>
                <button type="button" className="adm-inbox__row" aria-expanded={isOpen} onClick={() => void toggle(m)}>
                  {!m.read_at && <span className="adm-dot" aria-label={t("okunmamış", "unread")} />}
                  <span className="adm-inbox__from">{m.name}</span>
                  <span className="adm-inbox__subject">{m.subject || t("(konu yok)", "(no subject)")}</span>
                  <span className="adm-inbox__date">{fmt(m.created_at)}</span>
                </button>
                {isOpen && (
                  <div className="adm-inbox__body">
                    <p className="adm-inbox__meta">
                      <b>{m.name}</b> &lt;{m.email}&gt; · {m.lang.toUpperCase()} · {fmt(m.created_at)}
                    </p>
                    <p className="adm-inbox__text">{m.message}</p>
                    <div className="adm-inbox__actions">
                      <a className="adm-btn adm-btn--primary adm-btn--small" href={`mailto:${m.email}?subject=${encodeURIComponent(replySubject)}`}>
                        {t("E-postayla yanıtla", "Reply by email")}
                      </a>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--small" onClick={() => void markRead(m, !m.read_at)}>
                        {m.read_at ? t("Okunmadı yap", "Mark unread") : t("Okundu yap", "Mark read")}
                      </button>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--small adm-inbox__delete" onClick={() => void remove(m)}>
                        {t("Sil", "Delete")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
