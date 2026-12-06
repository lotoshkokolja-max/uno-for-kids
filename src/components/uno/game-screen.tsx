import { useEffect, useRef, useState } from "react";
import { Copy, Flag, Plus, RotateCcw, RotateCw, SkipForward, Volume2, VolumeX } from "lucide-react";
import { CardButton, CardFace } from "@/components/uno/card-view";
import { LanguageSwitcher } from "@/components/uno/language-switcher";
import { fill, useI18n } from "@/lib/i18n";
import type { ChatMessage, Color, PersonalView } from "@/lib/uno/engine";

const PIP: Record<Color, string> = {
  red: "bg-uno-red",
  blue: "bg-uno-blue",
  green: "bg-uno-green",
  yellow: "bg-uno-yellow",
};

export interface CoverState {
  name: string;
  witness: boolean;
  canCatch: boolean;
}

export function GameScreen({
  view,
  mode,
  banner,
  notice,
  soundOn,
  copied,
  cover,
  chat,
  onPlay,
  onDraw,
  onPass,
  onUno,
  onCatch,
  onGiveUp,
  onColor,
  onCancelColor,
  onAgain,
  onCopy,
  onToggleSound,
  onReveal,
  onWitnessContinue,
  onChat,
}: {
  view: PersonalView;
  mode: "local" | "online";
  banner: string | null;
  notice: string | null;
  soundOn: boolean;
  copied: boolean;
  cover: CoverState | null;
  chat: ChatMessage[];
  onPlay: (id: string) => void;
  onDraw: () => void;
  onPass: () => void;
  onUno: () => void;
  onCatch: () => void;
  onGiveUp: () => void;
  onColor: (color: Color) => void;
  onCancelColor: () => void;
  onAgain: () => void;
  onCopy?: () => void;
  onToggleSound: () => void;
  onReveal?: () => void;
  onWitnessContinue?: () => void;
  onChat?: (text: string) => void;
}) {
  const { t } = useI18n();
  const [giveArmed, setGiveArmed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);
  const hand = cover ? [] : (view.you?.hand ?? []);
  const playable = new Set(cover ? [] : view.playableIds);
  const others = view.players.filter((p) => !p.isYou);
  const showCatch = view.canCatch && !view.canUno;
  const showBoth = view.canCatch && view.canUno;

  useEffect(() => {
    if (!chatOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!chatRef.current?.contains(event.target as Node)) setChatOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [chatOpen]);

  const unoDisabled = !view.canUno;
  const unoLabel = view.unoCalledLabel && !view.canUno ? t.unoCalled : t.uno;

  return (
    <section className="relative flex h-dvh max-h-dvh flex-col overflow-hidden bg-bg text-fg">
      {cover ? null : <LanguageSwitcher />}
      <div className="flex min-h-0 flex-1 pt-14" inert={cover ? true : undefined}>
        <div className="flex min-w-0 flex-1 flex-col px-2 pb-2 sm:px-4">
          <div className="flex flex-wrap justify-center gap-2">
            {others.map((player) => (
              <div
                key={player.id}
                className={`min-w-24 rounded-2xl px-3 py-2 text-center ${player.isCurrent ? "bg-surface-2 ring-2 ring-accent" : "bg-surface"} ${player.surrendered ? "opacity-60" : ""}`}
              >
                <div className="truncate text-sm font-extrabold">{player.name}</div>
                <div className="text-xs text-muted">
                  {player.surrendered ? t.surrendered : fill(t.cards, { n: player.cardCount })}
                  {!player.connected && !player.surrendered ? ` · ${t.offline}` : ""}
                </div>
                {player.unoBadge ? <div className="mt-1 text-xs font-extrabold text-accent">{t.unoMark}</div> : null}
              </div>
            ))}
          </div>

          <div className="flex flex-1 items-center justify-center gap-4 sm:gap-8">
            <div className="flex flex-col items-center gap-1">
              <div className="uno-card flex flex-col items-center justify-center bg-surface-2 text-center text-xs font-extrabold text-muted">
                {t.deck}
                <span className="mt-1 block text-lg text-fg">{view.deckCount}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {view.topCard ? (
                <CardFace card={view.topCard} paint={view.topPaint} />
              ) : (
                <div className="uno-card bg-surface" />
              )}
              <div className="flex flex-col items-center gap-1" title={t.currentColor}>
                <span className="text-xs text-muted">{t.currentColor}</span>
                <span
                  className={`size-11 rounded-full ring-2 ring-fg/30 ${view.currentColor ? PIP[view.currentColor] : "bg-surface-2"}`}
                  aria-label={view.currentColor ? t.colors[view.currentColor] : t.currentColor}
                />
              </div>
            </div>
          </div>

          <div className="uno-hand flex items-end gap-2 overflow-x-auto px-1 pt-2 pb-1">
            {hand.map((card) => (
              <CardButton key={card.id} card={card} playable={playable.has(card.id)} onPlay={onPlay} />
            ))}
          </div>
          {view.you ? (
            <p className="truncate text-center text-sm text-muted">
              {view.you.name}
              {view.yourTurn ? ` · ${t.yourTurn}` : ""}
              {view.you.unoDeclared && view.you.hand.length === 1 ? ` · ${t.unoMark}` : ""}
            </p>
          ) : null}
        </div>

        <aside className="flex w-rail shrink-0 flex-col items-stretch gap-1.5 overflow-y-auto bg-surface px-1.5 py-2">
          {showBoth ? (
            <>
              <button type="button" className="btn-accent uno-pulse min-h-12" onClick={onUno} aria-label={t.aria.uno}>
                {t.uno}
              </button>
              <button type="button" className="btn-accent min-h-12" onClick={onCatch} aria-label={t.aria.catch}>
                {t.catch}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!showCatch && unoDisabled}
              className={`min-h-12 ${showCatch || view.canUno ? "btn-accent" : "btn-quiet"} ${view.canUno ? "uno-pulse" : ""}`}
              onClick={showCatch ? onCatch : onUno}
              aria-label={showCatch ? t.aria.catch : t.aria.uno}
            >
              {showCatch ? t.catch : unoLabel}
            </button>
          )}
          <button type="button" className="btn-quiet" disabled={!view.canDraw} onClick={onDraw} aria-label={t.aria.draw} title={t.draw}>
            <Plus className="mx-auto size-5" />
            <span className="mt-0.5 block text-xs leading-tight">{t.draw}</span>
          </button>
          <button type="button" className="btn-quiet" disabled={!view.canPass} onClick={onPass} aria-label={t.aria.pass} title={t.pass}>
            <SkipForward className="mx-auto size-5" />
            <span className="mt-0.5 block text-xs leading-tight">{t.pass}</span>
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={!view.canGiveUp}
            aria-label={t.aria.giveUp}
            title={t.giveUp}
            onClick={() => {
              if (!giveArmed) {
                setGiveArmed(true);
                return;
              }
              setGiveArmed(false);
              onGiveUp();
            }}
          >
            <Flag className="mx-auto size-4" />
            <span className="mt-0.5 block text-xs leading-tight">{giveArmed ? t.giveUpSure : t.giveUp}</span>
          </button>
          <p className="px-0.5 text-center text-xs leading-tight text-muted">
            {view.yourTurn ? t.yourTurn : fill(t.theirTurn, { name: view.currentName })}
          </p>
          <p className="flex items-center justify-center gap-1 text-xs text-muted" title={view.direction === 1 ? t.directionCw : t.directionCcw}>
            {view.direction === 1 ? <RotateCw className="size-4" /> : <RotateCcw className="size-4" />}
          </p>
          {mode === "online" ? (
            <>
              <p className="text-center text-xs font-extrabold tracking-wide">{view.code}</p>
              <button type="button" className="btn-quiet" onClick={onCopy} aria-label={t.aria.copy} title={t.copyLink}>
                <Copy className="mx-auto size-4" />
                <span className="mt-0.5 block text-xs leading-tight">{copied ? t.copied : t.copyLink}</span>
              </button>
            </>
          ) : null}
          <button type="button" className="btn-quiet mt-auto" onClick={onToggleSound} aria-label={t.aria.sound} aria-pressed={soundOn} title={soundOn ? t.soundOn : t.soundOff}>
            {soundOn ? <Volume2 className="mx-auto size-4" /> : <VolumeX className="mx-auto size-4" />}
          </button>
        </aside>
      </div>

      {mode === "online" ? (
        <div ref={chatRef} className="relative z-20 border-t border-surface-2 bg-surface">
          {chatOpen ? (
            <div className="flex max-h-36 flex-col gap-2 px-3 py-2">
              <div className="min-h-12 flex-1 overflow-y-auto text-sm">
                {chat.length === 0 ? <p className="text-muted">{t.chatEmpty}</p> : null}
                {chat.map((message) => (
                  <p key={message.id} className="break-words">
                    <span className="font-extrabold">{message.name}: </span>
                    {message.text}
                  </p>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = draft.slice(0, 100);
                  if (!text.trim()) return;
                  onChat?.(text);
                  setDraft("");
                }}
              >
                <input
                  value={draft}
                  maxLength={100}
                  onChange={(event) => setDraft(event.target.value.slice(0, 100))}
                  placeholder={t.chatPlaceholder}
                  className="min-h-11 flex-1 rounded-full bg-bg px-3 text-sm text-fg outline-none"
                  aria-label={t.chatTitle}
                />
                <button type="submit" className="min-h-11 rounded-full bg-accent px-4 font-extrabold text-accent-fg">
                  {t.chatSend}
                </button>
              </form>
            </div>
          ) : null}
          <button type="button" className="flex h-chat w-full items-center px-4 text-left text-sm text-muted" onClick={() => setChatOpen((open) => !open)} aria-expanded={chatOpen} aria-label={chatOpen ? t.aria.closeChat : t.chatTitle}>
            {t.chatTitle}
          </button>
        </div>
      ) : null}

      {banner ? (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-accent px-5 py-3 text-center text-lg font-extrabold text-accent-fg shadow-lg">
          {banner}
        </div>
      ) : null}
      {notice ? (
        <div className="pointer-events-none absolute bottom-16 left-1/2 z-30 max-w-[16rem] -translate-x-1/2 rounded-xl bg-surface-2 px-3 py-2 text-center text-sm text-fg">
          {notice}
        </div>
      ) : null}

      {view.choosingColor ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-bg/80 p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface p-5">
            <h2 className="text-center text-xl font-extrabold">{t.colorTitle}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(["red", "blue", "green", "yellow"] as const).map((color) => (
                <button key={color} type="button" className={`min-h-24 rounded-2xl text-lg font-extrabold text-fg ${PIP[color]}`} onClick={() => onColor(color)}>
                  {t.colors[color]}
                </button>
              ))}
            </div>
            {view.canCancelColor ? (
              <button type="button" className="mt-3 min-h-11 w-full rounded-full bg-surface-2 font-extrabold" onClick={onCancelColor}>
                {t.colorCancel}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {!view.choosingColor && view.colorChooserName && view.phase === "chooseColor" ? (
        <div className="pointer-events-none absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-full bg-surface px-4 py-2 text-sm font-extrabold">
          {fill(t.colorWait, { name: view.colorChooserName })}
        </div>
      ) : null}

      {view.status === "finished" && view.winnerName ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-bg/80 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center">
            <h2 className="text-2xl font-extrabold">{fill(t.winner, { name: view.winnerName })}</h2>
            {mode === "local" || view.canAgain ? (
              <button type="button" className="mt-5 min-h-12 w-full rounded-full bg-accent font-extrabold text-accent-fg" onClick={onAgain}>
                {t.again}
              </button>
            ) : (
              <p className="mt-4 text-muted">{t.againWait}</p>
            )}
          </div>
        </div>
      ) : null}

      {cover ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-bg p-6">
          <LanguageSwitcher />
          <div className="w-full max-w-md text-center">
            <h2 className="text-2xl font-extrabold">{t.passTitle}</h2>
            <p className="mt-3 text-lg">{cover.witness ? fill(t.witnessBody, { name: cover.name }) : fill(t.passBody, { name: cover.name })}</p>
            {cover.canCatch ? (
              <button type="button" className="btn-accent uno-pulse mt-6 min-h-14 w-full text-lg" onClick={onCatch}>
                {t.catch}
              </button>
            ) : null}
            {cover.witness ? (
              <button type="button" className="mt-3 min-h-14 w-full rounded-full bg-surface-2 text-lg font-extrabold" onClick={onWitnessContinue}>
                {t.continue}
              </button>
            ) : (
              <button type="button" className="mt-3 min-h-14 w-full rounded-full bg-accent text-lg font-extrabold text-accent-fg" onClick={onReveal}>
                {t.itsMe}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
