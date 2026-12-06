import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  beginMatch,
  callUno,
  canCallUno,
  cancelColor,
  catchUno,
  chooseColor,
  createDeck,
  drawCard,
  emptyRoom,
  giveUp,
  makeRoom,
  passTurn,
  playCard,
  projectView,
  rematch,
  type Card,
  type Color,
  type Player,
  type Room,
} from "./engine.ts";

function rngFrom(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i] ?? 0;
    i += 1;
    return v;
  };
}

function P(id: string, hand: Card[] = []): Player {
  return { id, name: id, hand, unoDeclared: false, surrendered: false };
}

let seq = 0;
function num(color: Color, value: number): Card {
  seq += 1;
  return { id: `n${seq}`, kind: "number", color, value };
}
function special(kind: "skip" | "reverse" | "draw2", color: Color): Card {
  seq += 1;
  return { id: `s${seq}`, kind, color };
}
function wild(kind: "wild" | "wild4" = "wild"): Card {
  seq += 1;
  return { id: `w${seq}`, kind };
}

function room(players: Player[], patch: Partial<Room> = {}): Room {
  return makeRoom({
    code: "TEST",
    hostId: players[0]!.id,
    players,
    currentColor: "red",
    ...patch,
  });
}

describe("deck", () => {
  it("builds 108 cards with the classic counts", () => {
    const deck = createDeck();
    assert.equal(deck.length, 108);
    for (const color of ["red", "blue", "green", "yellow"] as const) {
      const mine = deck.filter((c) => "color" in c && c.color === color);
      assert.equal(mine.length, 25);
      assert.equal(mine.filter((c) => c.kind === "number" && c.value === 0).length, 1);
      for (let v = 1; v <= 9; v += 1) {
        assert.equal(mine.filter((c) => c.kind === "number" && c.value === v).length, 2);
      }
      assert.equal(mine.filter((c) => c.kind === "skip").length, 2);
      assert.equal(mine.filter((c) => c.kind === "reverse").length, 2);
      assert.equal(mine.filter((c) => c.kind === "draw2").length, 2);
    }
    assert.equal(deck.filter((c) => c.kind === "wild").length, 4);
    assert.equal(deck.filter((c) => c.kind === "wild4").length, 4);
  });
});

describe("play", () => {
  it("lets a wild land on any card and waits for a color", () => {
    const w = wild();
    const r = room([P("a", [w, num("blue", 3)]), P("b", [num("red", 1)])], {
      discard: [num("green", 9)],
      currentColor: "green",
    });
    const played = playCard(r, "a", w.id);
    assert.equal(played.ok, true);
    if (!played.ok) return;
    assert.equal(played.room.phase, "chooseColor");
    assert.equal(played.room.currentIndex, 0);
    assert.equal(topKind(played.room), "wild");
    const chosen = chooseColor(played.room, "a", "blue");
    assert.equal(chosen.ok, true);
    if (!chosen.ok) return;
    assert.equal(chosen.room.currentColor, "blue");
    assert.equal(chosen.room.currentIndex, 1);
    assert.equal(chosen.room.phase, "play");
    const view = projectView(chosen.room, "b");
    assert.equal(view.topPaint, "blue");
  });

  it("allows wild draw four only when the hand has no card of the current color", () => {
    const w4 = wild("wild4");
    const other = num("red", 7);
    const okRoom = room([P("a", [w4, other, wild()]), P("b", [num("yellow", 1)])], {
      discard: [num("yellow", 2)],
      currentColor: "yellow",
      deck: [num("green", 1), num("green", 2), num("green", 3), num("green", 4)],
    });
    const played = playCard(okRoom, "a", w4.id);
    assert.equal(played.ok, true);
    if (!played.ok) return;
    const done = chooseColor(played.room, "a", "red");
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.room.players[1]!.hand.length, 5);
    assert.equal(done.room.currentIndex, 0);
    assert.equal(done.room.currentColor, "red");

    const blocked = wild("wild4");
    const bad = room([P("a", [blocked, num("yellow", 4)]), P("b", [num("red", 1)])], {
      discard: [num("yellow", 2)],
      currentColor: "yellow",
    });
    const denied = playCard(bad, "a", blocked.id);
    assert.equal(denied.ok, false);
    if (denied.ok) return;
    assert.equal(denied.error, "DRAW4_NOT_ALLOWED");
  });

  it("refuses stacking draw-two and wild draw four", () => {
    const d2 = special("draw2", "blue");
    const onTwo = room([P("a", [d2]), P("b", [num("red", 1)])], {
      discard: [special("draw2", "red")],
      currentColor: "red",
    });
    const a = playCard(onTwo, "a", d2.id);
    assert.equal(a.ok, false);
    const w4 = wild("wild4");
    const onFour = room([P("a", [w4]), P("b", [num("blue", 1)])], {
      discard: [wild("wild4")],
      currentColor: "blue",
    });
    const b = playCard(onFour, "a", w4.id);
    assert.equal(b.ok, false);
    const twoOnFour = special("draw2", "blue");
    const mix = room([P("a", [twoOnFour]), P("b", [num("blue", 3)])], {
      discard: [wild("wild4")],
      currentColor: "blue",
    });
    const c = playCard(mix, "a", twoOnFour.id);
    assert.equal(c.ok, false);
  });

  it("draws only when nothing is playable, then offers a drawn wild", () => {
    const dead = num("blue", 4);
    const stock = [num("green", 1), wild()];
    const r = room([P("a", [dead]), P("b", [num("red", 2)])], {
      discard: [num("red", 8)],
      currentColor: "red",
      deck: stock,
    });
    const denied = drawCard(r, "a");
    assert.equal(denied.ok, true);
    if (!denied.ok) return;
    assert.equal(denied.room.phase, "drawn");
    assert.equal(denied.room.players[0]!.hand.length, 2);
    const passed = passTurn(denied.room, "a");
    assert.equal(passed.ok, true);
    if (!passed.ok) return;
    assert.equal(passed.room.currentIndex, 1);

    const again = room([P("a", [num("red", 1)]), P("b", [num("red", 2)])], {
      discard: [num("red", 3)],
      currentColor: "red",
      deck: [num("blue", 9)],
    });
    const no = drawCard(again, "a");
    assert.equal(no.ok, false);
    if (no.ok) return;
    assert.equal(no.error, "DRAW_NOT_ALLOWED");
  });

  it("auto-passes an unplayable draw and reshuffles the discard", () => {
    const top = num("red", 5);
    const buried = num("green", 1);
    const r = room([P("a", [num("blue", 2)]), P("b", [num("yellow", 3)])], {
      discard: [buried, top],
      currentColor: "red",
      deck: [],
    });
    const drawn = drawCard(r, "a", () => 0);
    assert.equal(drawn.ok, true);
    if (!drawn.ok) return;
    assert.equal(drawn.room.players[0]!.hand.some((c) => c.id === buried.id), true);
    assert.equal(drawn.room.discard.at(-1)?.id, top.id);
    assert.equal(drawn.room.currentIndex, 1);
  });

  it("treats a two-player reverse as a skip and lets the same player go again", () => {
    const rev = special("reverse", "red");
    const r = room([P("a", [rev, num("blue", 8)]), P("b", [num("red", 1)])], {
      discard: [num("red", 4)],
      currentColor: "red",
    });
    const played = playCard(r, "a", rev.id);
    assert.equal(played.ok, true);
    if (!played.ok) return;
    assert.equal(played.room.direction, -1);
    assert.equal(played.room.currentIndex, 0);
  });
});

describe("opening", () => {
  it("asks the first player for a color when the opening card is wild", () => {
    const players = [P("a"), P("b")];
    const lobby = emptyRoom("ABCD", players[0]!);
    lobby.players.push(players[1]!);
    const deal = dealOrder(players.length, wild());
    const started = beginMatch(lobby, () => 0, { first: "zero", deck: deal.deck });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    assert.equal(started.room.phase, "chooseColor");
    assert.equal(started.room.currentColor, null);
    assert.equal(started.room.currentIndex, 0);
    const color = chooseColor(started.room, "a", "green");
    assert.equal(color.ok, true);
    if (!color.ok) return;
    assert.equal(color.room.currentColor, "green");
    assert.equal(color.room.currentIndex, 0);
    assert.equal(color.room.phase, "play");
  });

  it("returns an opening wild draw four and flips another card", () => {
    const players = [P("a"), P("b")];
    const lobby = emptyRoom("ABCD", players[0]!);
    lobby.players.push(players[1]!);
    const deal = dealOrder(2, wild("wild4"), [num("blue", 6)]);
    const started = beginMatch(lobby, () => 0, { deck: deal.deck });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    assert.notEqual(started.room.discard.at(-1)?.kind, "wild4");
    assert.equal(started.room.phase, "play");
    assert.ok(started.room.currentColor);
  });

  it("skips the first player when the opening card is skip or draw two", () => {
    const players = [P("a"), P("b"), P("c")];
    const lobby = emptyRoom("ABCD", players[0]!);
    lobby.players.push(players[1]!, players[2]!);
    const skip = beginMatch(lobby, () => 0, {
      deck: dealOrder(3, special("skip", "red")).deck,
    });
    assert.equal(skip.ok, true);
    if (!skip.ok) return;
    assert.equal(skip.room.currentIndex, 1);

    const draw = beginMatch(lobby, () => 0, {
      deck: dealOrder(3, special("draw2", "yellow"), [num("green", 1), num("green", 2)]).deck,
    });
    assert.equal(draw.ok, true);
    if (!draw.ok) return;
    assert.equal(draw.room.players[0]!.hand.length, 9);
    assert.equal(draw.room.currentIndex, 1);
  });
});

describe("uno", () => {
  it("enables the call only on your turn with 2 cards, or with 1 during the catch window", () => {
    const a = P("a", [num("red", 1), num("red", 2)]);
    const b = P("b", [num("blue", 3), num("blue", 4), num("blue", 5)]);
    const r = room([a, b], { discard: [num("red", 9)], currentColor: "red", currentIndex: 1 });
    assert.equal(canCallUno(r, r.players[0]!), false);
    r.currentIndex = 0;
    assert.equal(canCallUno(r, r.players[0]!), true);
    r.players[0]!.hand = [num("red", 1), num("red", 2), num("red", 3)];
    assert.equal(canCallUno(r, r.players[0]!), false);

    const lone = num("red", 4);
    const late = room([P("a", [lone]), P("b", [num("red", 1), num("red", 2)])], {
      discard: [num("red", 8)],
      currentColor: "red",
      currentIndex: 1,
      catch: { targetId: "a" },
    });
    assert.equal(canCallUno(late, late.players[0]!), true);
    const called = callUno(late, "a");
    assert.equal(called.ok, true);
    if (!called.ok) return;
    assert.equal(called.room.players[0]!.unoDeclared, true);
    assert.equal(called.room.catch, null);
    assert.equal(called.room.events.at(-1)?.type, "uno");
  });

  it("penalizes a missed uno and ignores a false catch", () => {
    const targetCard = num("red", 1);
    const r = room(
      [P("a", [targetCard]), P("b", [num("blue", 2), num("blue", 3)]), P("c", [num("green", 4)])],
      {
        discard: [num("red", 6)],
        currentColor: "red",
        currentIndex: 1,
        catch: { targetId: "a" },
        deck: [num("yellow", 1), num("yellow", 2), num("yellow", 3)],
      },
    );
    const ignored = catchUno(r, "a");
    assert.equal(ignored.ok, true);
    if (!ignored.ok) return;
    assert.equal(ignored.room.players[0]!.hand.length, 1);
    assert.equal(ignored.room.version, r.version);

    const caught = catchUno(r, "c");
    assert.equal(caught.ok, true);
    if (!caught.ok) return;
    assert.equal(caught.room.players[0]!.hand.length, 3);
    assert.equal(caught.room.currentIndex, 1);
    assert.equal(caught.room.events.at(-1)?.type, "penalty");
    assert.equal(caught.room.catch, null);

    const closed = room(
      [P("a", [num("red", 1)]), P("b", [num("red", 3), num("blue", 8)])],
      {
        discard: [num("red", 2)],
        currentColor: "red",
        currentIndex: 1,
        catch: { targetId: "a" },
        deck: [num("green", 9)],
      },
    );
    const moved = playCard(closed, "b", closed.players[1]!.hand[0]!.id);
    assert.equal(moved.ok, true);
    if (!moved.ok) return;
    assert.equal(moved.room.catch?.targetId, "b");
    assert.equal(moved.room.players[0]!.hand.length, 1);
    const late = catchUno(moved.room, "b");
    assert.equal(late.ok, true);
    if (!late.ok) return;
    assert.equal(late.room.players[0]!.hand.length, 1);
  });
});

describe("endings", () => {
  it("drops a surrender under the top card and crowns the last player", () => {
    const top = num("red", 9);
    const r = room(
      [P("a", [num("blue", 1), num("blue", 2)]), P("b", [num("red", 3)])],
      { discard: [num("green", 1), top], currentColor: "red" },
    );
    const out = giveUp(r, "a");
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.room.status, "finished");
    assert.equal(out.room.winnerId, "b");
    assert.equal(out.room.discard.at(-1)?.id, top.id);
    assert.equal(out.room.currentColor, "red");
    assert.equal(out.room.players[0]!.hand.length, 0);
  });

  it("hides opponent hands in the personal view", () => {
    const secret = num("blue", 8);
    const mine = num("red", 2);
    const r = room([P("a", [mine]), P("b", [secret, num("green", 3)])], {
      discard: [num("red", 1)],
      currentColor: "red",
      deck: [num("yellow", 5), wild("wild4")],
    });
    const view = projectView(r, "a");
    const blob = JSON.stringify(view);
    assert.equal(blob.includes(secret.id), false);
    assert.equal(blob.includes("wild4"), false);
    assert.equal(view.you?.hand.length, 1);
    assert.equal(view.players[1]!.cardCount, 2);
    assert.equal("hand" in view.players[1]!, false);
  });

  it("restarts for everyone including someone who had surrendered", () => {
    const r = room([P("a", []), P("b", [num("red", 1)])], {
      status: "finished",
      phase: "finished",
      winnerId: "a",
      players: [
        { ...P("a"), surrendered: true, hand: [] },
        P("b", [num("red", 1)]),
      ],
    });
    const again = rematch(r, "a", () => 0.3, false);
    assert.equal(again.ok, true);
    if (!again.ok) return;
    assert.equal(again.room.status, "playing");
    assert.equal(again.room.players.every((p) => p.hand.length === 7 && !p.surrendered), true);
    const stranger = rematch(r, "b");
    assert.equal(stranger.ok, false);
  });
});

function topKind(r: Room): string | undefined {
  return r.discard.at(-1)?.kind;
}

function dealOrder(playerCount: number, opening: Card, extraTop: Card[] = []): { deck: Card[] } {
  const fillers: Card[] = [];
  for (let i = 0; i < playerCount * 7; i += 1) fillers.push(num("red", (i % 9) + 1));
  const rest = [num("green", 8), num("blue", 8), ...extraTop];
  const order = [...fillers, opening];
  const deck = [...rest, ...order.slice().reverse()];
  return { deck };
}
