import { useEffect, useRef, useState } from "react";
import { GameScreen, type CoverState } from "@/components/uno/game-screen";
import { LanguageSwitcher } from "@/components/uno/language-switcher";
import { RulesBlock } from "@/components/uno/rules-block";
import { fill, useI18n } from "@/lib/i18n";
import {
  addPlayer,
  beginMatch,
  callUno,
  cancelColor,
  catchUno,
  chooseColor,
  cleanName,
  drawCard,
  emptyRoom,
  giveUp,
  passTurn,
  playCard,
  projectView,
  rematch,
  type Color,
  type GameEvent,
  type Room,
} from "@/lib/uno/engine";
import { setSoundEnabled, soundEnabled } from "@/lib/uno/client";
import { playCue, unlockSound } from "@/lib/uno/sounds";

interface Cover {
  playerId: string;
  witness: boolean;
  thenId?: string;
}

export function LocalPlay() {
  const { t } = useI18n();
  const [names, setNames] = useState(["", ""]);
  const [room, setRoom] = useState<Room | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [cover, setCover] = useState<Cover | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const seen = useRef(new Set<string>());
  const bannerTimer = useRef<number | null>(null);

  useEffect(() => {
    setSoundOn(soundEnabled());
  }, []);

  function note(next: Room) {
    const fresh = next.events.filter((event) => !seen.current.has(event.id));
    let last: GameEvent | null = null;
    for (const event of fresh) {
      seen.current.add(event.id);
      last = event;
      if (event.type === "uno") playCue("uno");
      if (event.type === "penalty") playCue("penalty");
      if (event.type === "win") playCue("win");
    }
    if (!last) return;
    const text =
      last.type === "uno"
        ? fill(t.bannerUno, { name: last.name })
        : last.type === "penalty"
          ? fill(t.bannerPenalty, { name: last.name, by: last.byName ?? "" })
          : null;
    if (!text) return;
    setBanner(text);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => setBanner(null), 2000);
  }

  function openCover(next: Room) {
    const current = next.players[next.currentIndex];
    if (!current) return;
    if (next.catch && next.catch.targetId === current.id) {
      const witness = next.players.find((player) => !player.surrendered && player.id !== current.id);
      if (witness) {
        setCover({ playerId: witness.id, witness: true, thenId: current.id });
        setRevealed(false);
        return;
      }
    }
    setCover({ playerId: current.id, witness: false });
    setRevealed(false);
  }

  function commit(next: Room, mode: "quiet" | "continue" | "cover") {
    setRoom(next);
    note(next);
    if (next.status === "finished") {
      setCover(null);
      setRevealed(true);
      return;
    }
    if (mode === "quiet") return;
    if (mode === "continue") {
      setCover(null);
      setRevealed(true);
      return;
    }
    openCover(next);
  }

  function fail(error: string) {
    const known = t.errors[error as keyof typeof t.errors];
    setNotice(known ?? t.errors.NOT_ALLOWED);
  }

  function start() {
    unlockSound();
    const cleaned = names.map((name) => cleanName(name)).filter(Boolean);
    if (cleaned.length < 2) {
      setNotice(t.needNames);
      return;
    }
    const people = cleaned.map((name, index) => ({
      id: `local-${index + 1}`,
      name,
      hand: [],
      unoDeclared: false,
      surrendered: false,
    }));
    let lobby = emptyRoom("LOCAL", people[0]!);
    for (const person of people.slice(1)) {
      const added = addPlayer(lobby, person);
      if (!added.ok) {
        fail(added.error);
        return;
      }
      lobby = added.room;
    }
    const started = beginMatch(lobby, undefined, { first: "zero" });
    if (!started.ok) {
      fail(started.error);
      return;
    }
    seen.current = new Set();
    setNotice(null);
    setRoom(started.room);
    openCover(started.room);
  }

  if (!room) {
    return (
      <div className="bg-bg text-fg">
        <section className="relative mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-16">
          <LanguageSwitcher />
          <h1 className="text-3xl font-extrabold">{t.playLocal}</h1>
          <p className="mt-2 text-muted">{t.players}</p>
          <div className="mt-4 flex flex-col gap-2">
            {names.map((name, index) => (
              <div key={index} className="flex gap-2">
                <input
                  value={name}
                  maxLength={16}
                  aria-label={fill(t.playerName, { n: index + 1 })}
                  placeholder={fill(t.playerName, { n: index + 1 })}
                  onChange={(event) => {
                    const next = names.slice();
                    next[index] = event.target.value;
                    setNames(next);
                  }}
                  className="min-h-11 flex-1 rounded-full bg-surface px-4 text-fg outline-none"
                />
                {names.length > 2 ? (
                  <button
                    type="button"
                    className="min-h-11 rounded-full bg-surface-2 px-3 text-sm font-extrabold"
                    onClick={() => setNames(names.filter((_, i) => i !== index))}
                  >
                    {t.remove}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          {names.length < 8 ? (
            <button type="button" className="mt-3 min-h-11 text-left font-extrabold text-accent" onClick={() => setNames([...names, ""])}>
              {t.addPlayer}
            </button>
          ) : null}
          {notice ? <p className="mt-3 text-sm text-danger">{notice}</p> : null}
          <button type="button" className="mt-4 min-h-12 rounded-full bg-accent font-extrabold text-accent-fg" onClick={start}>
            {t.startGame}
          </button>
        </section>
        <RulesBlock />
      </div>
    );
  }

  const seatId = revealed ? room.players[room.currentIndex]?.id : cover?.playerId;
  const view = projectView(room, seatId ?? null);
  if (!revealed && view.you) {
    view.you.hand = [];
    view.playableIds = [];
    view.canDraw = false;
    view.canPass = false;
    view.choosingColor = false;
  }
  const coverPlayer = cover ? room.players.find((player) => player.id === cover.playerId) : undefined;
  const coverView: CoverState | null = cover
    ? { name: coverPlayer?.name ?? "", witness: cover.witness, canCatch: view.canCatch }
    : null;

  const actor = room.players[room.currentIndex]?.id ?? "";

  return (
    <div className="bg-bg text-fg">
      <GameScreen
        view={view}
        mode="local"
        banner={banner}
        notice={notice}
        soundOn={soundOn}
        copied={false}
        cover={coverView}
        chat={[]}
        onPlay={(cardId) => {
          unlockSound();
          const result = playCard(room, actor, cardId);
          if (!result.ok) return fail(result.error);
          playCue("play");
          const mode = result.room.phase === "chooseColor" || result.room.phase === "drawn" ? "continue" : "cover";
          commit(result.room, mode);
        }}
        onDraw={() => {
          const result = drawCard(room, actor);
          if (!result.ok) return fail(result.error);
          playCue("draw");
          commit(result.room, result.room.phase === "drawn" ? "continue" : "cover");
        }}
        onPass={() => {
          const result = passTurn(room, actor);
          if (!result.ok) return fail(result.error);
          commit(result.room, "cover");
        }}
        onUno={() => {
          const result = callUno(room, actor);
          if (!result.ok) return fail(result.error);
          commit(result.room, "quiet");
        }}
        onCatch={() => {
          const who = cover?.playerId ?? actor;
          const result = catchUno(room, who);
          if (!result.ok) return fail(result.error);
          setNotice(null);
          setRoom(result.room);
          note(result.room);
        }}
        onGiveUp={() => {
          const result = giveUp(room, actor);
          if (!result.ok) return fail(result.error);
          commit(result.room, "cover");
        }}
        onColor={(color: Color) => {
          const wasStart = room.pending?.reason === "start";
          const result = chooseColor(room, actor, color);
          if (!result.ok) return fail(result.error);
          commit(result.room, wasStart ? "continue" : "cover");
        }}
        onCancelColor={() => {
          const result = cancelColor(room, actor);
          if (!result.ok) return fail(result.error);
          commit(result.room, "continue");
        }}
        onAgain={() => {
          const result = rematch(room, room.hostId, undefined, true);
          if (!result.ok) return fail(result.error);
          seen.current = new Set(result.room.events.map((event) => event.id));
          setRoom(result.room);
          openCover(result.room);
        }}
        onToggleSound={() => {
          const next = !soundOn;
          setSoundOn(next);
          setSoundEnabled(next);
          if (next) unlockSound();
        }}
        onReveal={() => {
          setCover(null);
          setRevealed(true);
        }}
        onWitnessContinue={() => {
          if (!cover?.thenId) return;
          setCover({ playerId: cover.thenId, witness: false });
          setRevealed(false);
        }}
      />
      <RulesBlock />
    </div>
  );
}
