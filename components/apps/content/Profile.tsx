"use client";
/* Guest profile. App: profile. Saves via useOS().setProfile({name, avatar}) and the visitor's own desktop cat (coat + name). */
import { useEffect, useRef, useState } from "react";
import type { AppProps } from "@/lib/os-types";
import { getContent } from "@/lib/content-i18n";
import { useLang } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import { useOS } from "@/components/os/OSContext";
import { AVATAR_KEYS, AVATAR_LABELS, avatarSvg, isAvatar } from "./avatars";
import { SvgSpan } from "./shared";
import { COATS, GUEST_CAT_EVENT, GUEST_CAT_KEY, GUEST_COATS, catPreview, isCoat, type CoatId, type GuestCat } from "@/lib/cat-sprites";

const CAT_NAMES: Record<CoatId, string> = { tarcin: "Tarçın", duman: "Duman", pamuk: "Pamuk", boncuk: "Boncuk", komur: "Gece" };
type CatChoice = CoatId | "none";

function readGuestCat(): GuestCat | null {
  const g = storage.get<Partial<GuestCat> | null>(GUEST_CAT_KEY, null);
  return g && isCoat(g.coat) && typeof g.name === "string" ? { coat: g.coat, name: g.name } : null;
}

export default function Profile({ winId, close }: AppProps) {
  const os = useOS();
  const { lang, t } = useLang();
  const O = getContent(lang).owner;
  const first = O.shortName || "Serdar";
  const osName = O.os || "SerdarOS 96";
  const [avatar, setAvatar] = useState<string>(() => (isAvatar(os.profile.avatar) ? os.profile.avatar : AVATAR_KEYS[0]));
  const [name, setName] = useState<string>(() => (os.profile.saved ? os.profile.name : ""));
  const [confirming, setConfirming] = useState(false);
  const [catChoice, setCatChoice] = useState<CatChoice>(() => {
    if (!os.profile.saved) return "tarcin";
    return readGuestCat()?.coat ?? "none";
  });
  const [catName, setCatName] = useState<string>(() => readGuestCat()?.name ?? "");
  const nameRef = useRef<HTMLInputElement>(null);
  const resetBtnRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const didMount = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => { try { nameRef.current?.focus({ preventScroll: true }); } catch { /* ignore */ } }, 30);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!didMount.current) { didMount.current = true; return; }
    if (confirming) confirmRef.current?.querySelector("button")?.focus();
    else resetBtnRef.current?.focus();
  }, [confirming]);

  function save() {
    const n = name.trim().slice(0, 24) || t("Misafir", "Guest");
    os.setProfile({ name: n, avatar });
    let catMsg = "";
    if (catChoice === "none") {
      storage.set(GUEST_CAT_KEY, null);
    } else {
      const cn = catName.trim().slice(0, 16) || CAT_NAMES[catChoice];
      storage.set(GUEST_CAT_KEY, { coat: catChoice, name: cn });
      catMsg = t(" " + cn + " masaüstüne geldi, alt barda seni bekliyor.", " " + cn + " has arrived and is waiting for you above the taskbar.");
    }
    window.dispatchEvent(new Event(GUEST_CAT_EVENT));
    os.notify(t("Hoş geldin, " + n + "! Profilin kaydedildi.", "Welcome, " + n + "! Your profile has been saved.") + catMsg);
    close();
  }

  function resetAll() {
    storage.clearAll();
    os.notify(t("Profil sıfırlandı. Temiz bir başlangıç!", "Profile reset. A fresh start!"));
    // Not cleared on unmount on purpose: restart() unmounts this window.
    setTimeout(() => os.restart(), 400);
  }

  const nameId = "guest-name-" + winId;
  const catNameId = "guest-cat-name-" + winId;
  const catGroup = "guest-cat-" + winId;
  const group = "avatar-" + winId;

  return (
    <div className="guest-profile">
      <div className="guest-profile__intro">
        <p className="guest-profile__eyebrow">{t("SerdarOS'ta küçük bir köşe", "A little corner of SerdarOS")}</p>
        <h3>{t("Kendini evinde hisset.", "Make yourself at home.")}</h3>
        <p>{t("Bir avatar seç, adını bırak. " + first + "'ın bilgisayarında misafirsin.", "Pick an avatar and leave your name. You're a guest on " + first + "'s computer.")}</p>
      </div>
      <div className="guest-profile__preview" aria-live="polite">
        <SvgSpan className="guest-profile__portrait" svg={avatarSvg(avatar)} />
        <div className="guest-profile__identity">
          <span className="guest-profile__preview-label">{t("Misafir kartı", "Guest pass")}</span>
          <strong>{name.trim() || t("Misafir", "Guest")}</strong>
          <span>{"Guest on " + osName}</span>
        </div>
        <span className="guest-profile__pass-number" aria-hidden="true">96</span>
      </div>

      <fieldset className="guest-profile__cats">
        <legend>{t("Avatarını seç", "Choose your avatar")}</legend>
        <div className="guest-profile__cat-grid">
          {AVATAR_KEYS.map((k) => (
            <label key={k} className="guest-profile__cat-option">
              <input type="radio" name={group} value={k} checked={k === avatar} onChange={() => setAvatar(k)} />
              <span className="guest-profile__cat-tile">
                <SvgSpan svg={avatarSvg(k)} />
                {AVATAR_LABELS[k]?.[lang] || k}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="guest-profile__cats guest-profile__pets">
        <legend>{t("Kendi kedini seç", "Pick your own cat")}</legend>
        <p className="guest-profile__pets-intro">
          {t("Seçtiğin kedi alt barda Kömür'ün yanında gezecek. Sağ tıklayıp durumuna bakabilir, onu besleyebilirsin.", "Your cat will roam above the taskbar next to Kömür. Right-click it to see how it's doing and to feed it.")}
        </p>
        <div className="guest-profile__cat-grid guest-profile__pet-grid">
          {GUEST_COATS.map((k) => (
            <label key={k} className="guest-profile__cat-option">
              <input type="radio" name={catGroup} value={k} checked={catChoice === k} onChange={() => setCatChoice(k)} />
              <span className="guest-profile__cat-tile guest-profile__pet-tile">
                <SvgSpan svg={catPreview(k, 44)} />
                {COATS[k].label[lang]}
              </span>
            </label>
          ))}
          <label className="guest-profile__cat-option">
            <input type="radio" name={catGroup} value="none" checked={catChoice === "none"} onChange={() => setCatChoice("none")} />
            <span className="guest-profile__cat-tile guest-profile__pet-tile">
              <span className="guest-profile__pet-none" aria-hidden="true">✕</span>
              {t("Kedisiz", "No cat")}
            </span>
          </label>
        </div>
        {catChoice !== "none" && (
          <div className="guest-profile__name guest-profile__pet-name">
            <label htmlFor={catNameId}>{t("Kedinin adı", "Your cat's name")}</label>
            <input
              id={catNameId}
              type="text"
              maxLength={16}
              placeholder={CAT_NAMES[catChoice]}
              autoComplete="off"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
            />
          </div>
        )}
      </fieldset>

      <div className="guest-profile__name">
        <label htmlFor={nameId}>{t("Adın", "Your name")}</label>
        <input
          ref={nameRef}
          id={nameId}
          type="text"
          maxLength={24}
          placeholder={t("Misafir", "Guest")}
          autoComplete="nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
        />
        <p>{t("Start menüsünde ve karşılama ekranında bu adı göreceksin.", "You'll see this name in the start menu and on the welcome screen.")}</p>
      </div>

      <div className="guest-profile__actions">
        <span>{t("Bu cihazda hatırlanır.", "Remembered on this device.")}</span>
        <button type="button" onClick={close}>{t("Belki sonra", "Maybe later")}</button>
        <button type="button" className="guest-profile__save" onClick={save}>{t("Kaydet ve devam et →", "Save and continue →")}</button>
      </div>

      <div className="guest-profile__reset">
        <div className="guest-profile__reset-heading">
          <div>
            <strong>{t("Temiz bir başlangıç?", "A fresh start?")}</strong>
            <p>{t("Tüm misafir verilerini bu tarayıcıdan sil.", "Delete all guest data from this browser.")}</p>
          </div>
          <button type="button" ref={resetBtnRef} onClick={() => setConfirming(true)}>{t("Profili sıfırla…", "Reset profile…")}</button>
        </div>
        <div className="guest-profile__reset-confirmation" role="alertdialog" hidden={!confirming} ref={confirmRef}>
          <h4>{t("Her şey sıfırlansın mı?", "Reset everything?")}</h4>
          <p>
            {t(
              "Misafir profilin, kedin, notların, mesaj taslağın ve oyun skorların bu cihazdan silinecek. Bu işlem geri alınamaz.",
              "Your guest profile, your cat, notes, message draft and game scores will be deleted from this device. This can't be undone.",
            )}
          </p>
          <div className="guest-profile__reset-actions">
            <button type="button" onClick={() => setConfirming(false)}>{t("Profilimi koru", "Keep my profile")}</button>
            <button type="button" className="guest-profile__reset-confirm" onClick={resetAll}>{t("Evet, her şeyi sıfırla", "Yes, reset everything")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
