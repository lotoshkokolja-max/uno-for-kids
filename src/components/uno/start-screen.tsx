import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LanguageSwitcher } from "@/components/uno/language-switcher";
import { RulesBlock } from "@/components/uno/rules-block";
import { useI18n } from "@/lib/i18n";
import { getPlayerId, getSavedName, saveName, unoApi } from "@/lib/uno/client";

export function StartScreen() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(getSavedName());
  }, []);

  function remember() {
    const clean = name.trim();
    if (!clean) {
      setNotice(t.errors.NAME_REQUIRED);
      return null;
    }
    saveName(clean);
    setNotice(null);
    return clean;
  }

  return (
    <div className="bg-bg text-fg">
      <section className="relative mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-16">
        <LanguageSwitcher />
        <h1 className="text-4xl font-extrabold">{t.appName}</h1>
        <p className="mt-3 max-w-md text-muted">{t.tagline}</p>
        <label className="mt-6 text-sm text-muted" htmlFor="player-name">
          {t.nameLabel}
        </label>
        <input
          id="player-name"
          value={name}
          maxLength={16}
          placeholder={t.namePlaceholder}
          onChange={(event) => setName(event.target.value)}
          suppressHydrationWarning
          className="mt-2 min-h-12 w-full rounded-full bg-surface px-4 text-lg outline-none"
        />
        {notice ? <p className="mt-3 text-sm text-danger">{notice}</p> : null}
        <button
          type="button"
          className="mt-4 min-h-12 rounded-full bg-accent font-extrabold text-accent-fg"
          onClick={() => {
            if (!remember()) return;
            void navigate({ to: "/local" });
          }}
        >
          {t.playLocal}
        </button>
        <button
          type="button"
          className="mt-3 min-h-12 rounded-full bg-surface-2 font-extrabold"
          onClick={() => {
            if (!remember()) return;
            void unoApi({ action: "create", playerId: getPlayerId(), name: name.trim() }).then((result) => {
              if (!result.ok || !result.code) {
                setNotice(t.errors[result.error ?? "NOT_ALLOWED"]);
                return;
              }
              void navigate({ to: "/play/$code", params: { code: result.code } });
            });
          }}
        >
          {t.createRoom}
        </button>
        <div className="mt-6 flex flex-col gap-2">
          <input
            value={code}
            maxLength={6}
            aria-label={t.codeLabel}
            placeholder={t.codePlaceholder}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            suppressHydrationWarning
            className="min-h-12 w-full rounded-full bg-surface px-4 tracking-widest outline-none"
          />
          <button
            type="button"
            className="min-h-12 rounded-full bg-surface-2 px-4 font-extrabold"
            onClick={() => {
              if (!remember()) return;
              const next = code.trim().toUpperCase();
              if (!/^[A-Z0-9]{4,6}$/.test(next)) {
                setNotice(t.errors.ROOM_NOT_FOUND);
                return;
              }
              void navigate({ to: "/play/$code", params: { code: next } });
            }}
          >
            {t.join}
          </button>
        </div>
      </section>
      <RulesBlock />
    </div>
  );
}
