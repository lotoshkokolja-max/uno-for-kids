import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { GameScreen } from "@/components/uno/game-screen";
import { LanguageSwitcher } from "@/components/uno/language-switcher";
import { RulesBlock } from "@/components/uno/rules-block";
import { fill, useI18n } from "@/lib/i18n";
import { getPlayerId, getSavedName, saveName, setSoundEnabled, soundEnabled, unoApi, type UnoResponse } from "@/lib/uno/client";
import type { Color, GameEvent, PersonalView } from "@/lib/uno/engine";
import { playCue, unlockSound } from "@/lib/uno/sounds";

export function OnlinePlay({ code }: { code: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [name, setName] = useState("");
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<PersonalView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const seen = useRef(new Set<string>());
  const version = useRef(0);
  const playerId = useRef("");
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    playerId.current = getPlayerId();
    const saved = getSavedName();
    setName(saved);
    setSoundOn(soundEnabled());
    setReady(true);
  }, []);

  function apply(next: PersonalView) {
    if (next.version < version.current) return;
    version.current = next.version;
    setView(next);
    const fresh = next.events.filter((event) => !seen.current.has(event.id));
    let last: GameEvent | null = null;
    for (const event of fresh) {
      seen.current.add(event.id);
      last = event;
      if (event.type === "uno") playCue("uno");
      if (event.type === "penalty") playCue("penalty");
      if (event.type === "win") playCue("win");
    }
    if (!last || last.type === "win") return;
    const text =
      last.type === "uno"
        ? fill(t.bannerUno, { name: last.name })
        : fill(t.bannerPenalty, { name: last.name, by: last.byName ?? "" });
    setBanner(text);
    window.setTimeout(() => setBanner(null), 2000);
  }

  function explain(result: UnoResponse) {
    if (result.error === "ROOM_EXPIRED" || (result.error === "ROOM_NOT_FOUND" && version.current > 0)) {
      setClosed(true);
      return;
    }
    if (result.view) apply(result.view);
    const key = result.error ?? "NOT_ALLOWED";
    setNotice(t.errors[key as keyof typeof t.errors] ?? t.errors.NOT_ALLOWED);
  }

  async function send(body: Record<string, unknown>, sound?: "play" | "draw") {
    unlockSound();
    const result = await unoApi({ ...body, code, playerId: playerId.current });
    if (!result.ok || !result.view) {
      explain(result);
      return;
    }
    setNotice(null);
    if (sound) playCue(sound);
    apply(result.view);
  }

  useEffect(() => {
    if (!ready || !getSavedName() || closed) return;
    let stop = false;
    const join = async () => {
      const result = await unoApi({
        action: "join",
        code,
        playerId: playerId.current,
        name: getSavedName(),
      });
      if (stop) return;
      if (!result.ok || !result.view) {
        if (result.error === "ROOM_NOT_FOUND" || result.error === "ROOM_EXPIRED") {
          setError("ROOM_NOT_FOUND");
        } else {
          setError(result.error ?? "ROOM_NOT_FOUND");
        }
        return;
      }
      apply(result.view);
    };
    void join();
    const timer = window.setInterval(() => {
      void unoApi({ action: "poll", code, playerId: playerId.current }).then((result) => {
        if (stop) return;
        if (result.ok && result.view) {
          apply(result.view);
          return;
        }
        if ((result.error === "ROOM_EXPIRED" || result.error === "ROOM_NOT_FOUND") && version.current > 0) {
          setClosed(true);
        }
      });
    }, 1000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [ready, code, closed]);

  async function copyLink() {
    const href = router.buildLocation({ to: "/play/$code", params: { code } }).href;
    const absolute = new URL(href, window.location.href).toString();
    try {
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setNotice(t.errors.NOT_ALLOWED);
    }
  }

  if (!ready) {
    return <main className="h-dvh bg-bg" />;
  }

  if (closed) {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-lg flex-col justify-center bg-bg px-5 text-fg">
        <LanguageSwitcher />
        <h1 className="text-3xl font-extrabold">{t.roomClosedTitle}</h1>
        <p className="mt-3 text-muted">{t.roomClosedBody}</p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-5 font-extrabold text-accent-fg"
        >
          {t.roomClosedHome}
        </Link>
      </main>
    );
  }

  if (!view) {
    if (getSavedName() && !error) return <main className="h-dvh bg-bg" />;
    return (
      <div className="bg-bg text-fg">
        <section className="relative mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
          <LanguageSwitcher />
          <h1 className="text-3xl font-extrabold">{fill(t.lobbyTitle, { code: code.toUpperCase() })}</h1>
          {error ? <p className="mt-3 text-danger">{t.errors[error as keyof typeof t.errors] ?? t.errors.ROOM_NOT_FOUND}</p> : null}
          <label className="mt-4 text-sm text-muted" htmlFor="join-name">
            {t.nameLabel}
          </label>
          <input
            id="join-name"
            value={name}
            maxLength={16}
            placeholder={t.namePlaceholder}
            onChange={(event) => setName(event.target.value)}
            className="mt-2 min-h-11 rounded-full bg-surface px-4 outline-none"
          />
          <button
            type="button"
            className="mt-4 min-h-12 rounded-full bg-accent font-extrabold text-accent-fg"
            onClick={() => {
              const clean = name.trim();
              if (!clean) {
                setError("NAME_REQUIRED");
                return;
              }
              saveName(clean);
              setError(null);
              setReady(false);
              window.setTimeout(() => setReady(true), 0);
            }}
          >
            {t.join}
          </button>
          <Link to="/" className="mt-4 inline-block text-sm font-extrabold text-accent">
            {t.backHome}
          </Link>
        </section>
        <RulesBlock />
      </div>
    );
  }

  if (view.status === "lobby") {
    return (
      <div className="bg-bg text-fg">
        <section className="relative mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5">
          <LanguageSwitcher />
          <p className="text-sm text-muted">{t.roomCode}</p>
          <h1 className="text-4xl font-extrabold tracking-widest">{view.code}</h1>
          <ul className="mt-6 flex flex-col gap-2">
            {view.players.map((player) => (
              <li key={player.id} className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3">
                <span className="font-extrabold">
                  {player.name}
                  {player.isYou ? ` · ${t.you}` : ""}
                </span>
                {player.isHost ? <span className="text-sm text-accent">{t.host}</span> : null}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-muted">{view.canStart ? t.lobbyWait : t.lobbyYou}</p>
          {notice ? <p className="mt-2 text-sm text-danger">{notice}</p> : null}
          <button type="button" className="mt-4 min-h-12 rounded-full bg-surface-2 font-extrabold" onClick={() => void copyLink()}>
            {copied ? t.copied : t.copyLink}
          </button>
          {view.you?.isHost ? (
            <button
              type="button"
              className="mt-3 min-h-12 rounded-full bg-accent font-extrabold text-accent-fg disabled:opacity-40"
              disabled={!view.canStart}
              onClick={() => void send({ action: "start" })}
            >
              {t.startGame}
            </button>
          ) : null}
        </section>
        <RulesBlock />
      </div>
    );
  }

  return (
    <div className="bg-bg text-fg">
      <GameScreen
        view={view}
        mode="online"
        banner={banner}
        notice={notice}
        soundOn={soundOn}
        copied={copied}
        cover={null}
        chat={view.chat}
        onPlay={(cardId) => void send({ action: "play", cardId }, "play")}
        onDraw={() => void send({ action: "draw" }, "draw")}
        onPass={() => void send({ action: "pass" })}
        onUno={() => void send({ action: "uno" })}
        onCatch={() => void send({ action: "catch" })}
        onGiveUp={() => void send({ action: "giveUp" })}
        onColor={(color: Color) => void send({ action: "chooseColor", color })}
        onCancelColor={() => void send({ action: "cancelColor" })}
        onAgain={() => void send({ action: "again" })}
        onCopy={() => void copyLink()}
        onToggleSound={() => {
          const next = !soundOn;
          setSoundOn(next);
          setSoundEnabled(next);
          if (next) unlockSound();
        }}
        onChat={(text) => void send({ action: "chat", text: text.slice(0, 100) })}
      />
      <RulesBlock />
    </div>
  );
}
