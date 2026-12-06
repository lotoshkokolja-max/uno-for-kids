import { useI18n } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="absolute top-3 left-3 z-40 flex overflow-hidden rounded-full bg-surface text-sm font-extrabold" role="group" aria-label={t.aria.language}>
      <button
        type="button"
        aria-pressed={lang === "uk"}
        onClick={() => setLang("uk")}
        className={`min-h-11 min-w-11 px-3 ${lang === "uk" ? "bg-accent text-accent-fg" : "text-muted"}`}
      >
        {t.langUk}
      </button>
      <button
        type="button"
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
        className={`min-h-11 min-w-11 px-3 ${lang === "en" ? "bg-accent text-accent-fg" : "text-muted"}`}
      >
        {t.langEn}
      </button>
    </div>
  );
}
