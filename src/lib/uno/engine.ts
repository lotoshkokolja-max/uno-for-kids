/**
 * Shared Uno rules for local pass-and-play and the online room server.
 * Functions return a new room; they do not mutate the input.
 */

export const COLORS = ["red", "blue", "green", "yellow"] as const;
export type Color = (typeof COLORS)[number];

export type Card =
  | { id: string; kind: "number"; color: Color; value: number }
  | { id: string; kind: "skip" | "reverse" | "draw2"; color: Color }
  | { id: string; kind: "wild" | "wild4" };

export type ErrorCode =
  | "NOT_YOUR_TURN"
  | "CARD_NOT_IN_HAND"
  | "CARD_NOT_PLAYABLE"
  | "DRAW_NOT_ALLOWED"
  | "PASS_NOT_ALLOWED"
  | "WILD_COLOR_REQUIRED"
  | "INVALID_COLOR"
  | "DRAW4_NOT_ALLOWED"
  | "UNO_NOT_ALLOWED"
  | "ROOM_FULL"
  | "GAME_ALREADY_STARTED"
  | "ROOM_NOT_FOUND"
  | "ROOM_EXPIRED"
  | "NOT_HOST"
  | "NOT_IN_ROOM"
  | "NAME_REQUIRED"
  | "NOT_ALLOWED";

export interface Player {
  id: string;
  name: string;
  hand: Card[];
  unoDeclared: boolean;
  surrendered: boolean;
}

export interface PendingColor {
  playerId: string;
  cardId: string;
  reason: "start" | "play";
  resumeDrawn: boolean;
}

export interface GameEvent {
  id: string;
  type: "uno" | "penalty" | "win";
  playerId: string;
  name: string;
  byId?: string;
  byName?: string;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

export interface Room {
  version: number;
  code: string;
  hostId: string;
  status: "lobby" | "playing" | "finished";
  players: Player[];
  deck: Card[];
  discard: Card[];
  currentColor: Color | null;
  direction: 1 | -1;
  currentIndex: number;
  phase: "lobby" | "play" | "chooseColor" | "drawn" | "finished";
  pending: PendingColor | null;
  drawnCardId: string | null;
  catch: { targetId: string } | null;
  winnerId: string | null;
  events: GameEvent[];
  eventSeq: number;
  chat: ChatMessage[];
  chatSeq: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  cardCount: number;
  unoBadge: boolean;
  surrendered: boolean;
  connected: boolean;
  isHost: boolean;
  isCurrent: boolean;
  isYou: boolean;
}

export interface PersonalView {
  code: string;
  status: Room["status"];
  phase: Room["phase"];
  you: {
    id: string;
    name: string;
    hand: Card[];
    isHost: boolean;
    surrendered: boolean;
    unoDeclared: boolean;
  } | null;
  players: PublicPlayer[];
  topCard: Card | null;
  topPaint: "segments" | Color | null;
  currentColor: Color | null;
  direction: 1 | -1;
  deckCount: number;
  currentId: string | null;
  currentName: string;
  yourTurn: boolean;
  choosingColor: boolean;
  colorChooserId: string | null;
  colorChooserName: string | null;
  playableIds: string[];
  canDraw: boolean;
  canPass: boolean;
  canUno: boolean;
  unoCalledLabel: boolean;
  canCatch: boolean;
  catchTargetId: string | null;
  catchTargetName: string | null;
  canGiveUp: boolean;
  canCancelColor: boolean;
  canAgain: boolean;
  canStart: boolean;
  winnerId: string | null;
  winnerName: string | null;
  drawnCardId: string | null;
  events: GameEvent[];
  chat: ChatMessage[];
  version: number;
  playerCount: number;
}

export type Ok = { ok: true; room: Room };
export type Fail = { ok: false; error: ErrorCode };
export type Result = Ok | Fail;

export type Rng = () => number;

export function defaultRng(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0]! / 4294967296;
}

export function cleanName(input: string): string {
  return input.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
}

export function cleanChat(input: string): string {
  return input.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
}

export function createDeck(): Card[] {
  const cards: Card[] = [];
  let n = 1;
  const id = () => `c${n++}`;
  for (const color of COLORS) {
    cards.push({ id: id(), kind: "number", color, value: 0 });
    for (let value = 1; value <= 9; value += 1) {
      cards.push({ id: id(), kind: "number", color, value });
      cards.push({ id: id(), kind: "number", color, value });
    }
    for (const kind of ["skip", "reverse", "draw2"] as const) {
      cards.push({ id: id(), kind, color });
      cards.push({ id: id(), kind, color });
    }
  }
  for (let i = 0; i < 4; i += 1) cards.push({ id: id(), kind: "wild" });
  for (let i = 0; i < 4; i += 1) cards.push({ id: id(), kind: "wild4" });
  return cards;
}

export function shuffle<T>(list: T[], rng: Rng = defaultRng): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

export function emptyRoom(code: string, host: Player): Room {
  return {
    version: 1,
    code,
    hostId: host.id,
    status: "lobby",
    players: [{ ...host, hand: [], unoDeclared: false, surrendered: false }],
    deck: [],
    discard: [],
    currentColor: null,
    direction: 1,
    currentIndex: 0,
    phase: "lobby",
    pending: null,
    drawnCardId: null,
    catch: null,
    winnerId: null,
    events: [],
    eventSeq: 0,
    chat: [],
    chatSeq: 0,
  };
}

export function makeRoom(over: Partial<Room> & Pick<Room, "players" | "code" | "hostId">): Room {
  return {
    version: 1,
    status: "playing",
    deck: [],
    discard: [],
    currentColor: "red",
    direction: 1,
    currentIndex: 0,
    phase: "play",
    pending: null,
    drawnCardId: null,
    catch: null,
    winnerId: null,
    events: [],
    eventSeq: 0,
    chat: [],
    chatSeq: 0,
    ...over,
  };
}

function fail(error: ErrorCode): Fail {
  return { ok: false, error };
}

function ok(room: Room): Ok {
  room.version += 1;
  return { ok: true, room };
}

function clone(room: Room): Room {
  return structuredClone(room);
}

function top(room: Room): Card | null {
  return room.discard[room.discard.length - 1] ?? null;
}

function alive(room: Room): Player[] {
  return room.players.filter((p) => !p.surrendered);
}

function playerById(room: Room, id: string): Player | undefined {
  return room.players.find((p) => p.id === id);
}

function currentPlayer(room: Room): Player | undefined {
  return room.players[room.currentIndex];
}

export function isColor(value: unknown): value is Color {
  return typeof value === "string" && (COLORS as readonly string[]).includes(value);
}

function hasColor(hand: Card[], color: Color, exceptId?: string): boolean {
  return hand.some((c) => c.id !== exceptId && "color" in c && c.color === color);
}

export interface PlayContext {
  top: Card | null;
  currentColor: Color | null;
  hand: Card[];
  phase: Room["phase"];
  drawnCardId: string | null;
  yourTurn: boolean;
}

export function isCardPlayable(card: Card, ctx: PlayContext): boolean {
  if (!ctx.yourTurn) return false;
  if (ctx.phase !== "play" && ctx.phase !== "drawn") return false;
  if (ctx.phase === "drawn" && card.id !== ctx.drawnCardId) return false;
  if (!ctx.top || !ctx.currentColor) return false;
  const pile = ctx.top;
  const color = ctx.currentColor;
  if (card.kind === "draw2" && (pile.kind === "draw2" || pile.kind === "wild4")) return false;
  if (card.kind === "wild4" && (pile.kind === "wild4" || pile.kind === "draw2")) return false;
  if (card.kind === "wild") return true;
  if (card.kind === "wild4") return !hasColor(ctx.hand, color, card.id);
  if ("color" in card && card.color === color) return true;
  if (card.kind === "number" && pile.kind === "number" && card.value === pile.value) return true;
  if (card.kind === "skip" || card.kind === "reverse" || card.kind === "draw2") {
    return card.kind === pile.kind;
  }
  return false;
}

function playCtx(room: Room, player: Player): PlayContext {
  const current = currentPlayer(room);
  return {
    top: top(room),
    currentColor: room.currentColor,
    hand: player.hand,
    phase: room.phase,
    drawnCardId: room.drawnCardId,
    yourTurn: !!current && current.id === player.id && !player.surrendered,
  };
}

export function playableCards(room: Room, player: Player): Card[] {
  const ctx = playCtx(room, player);
  return player.hand.filter((c) => isCardPlayable(c, ctx));
}

function step(room: Room, from: number, dir: 1 | -1, steps: number): number {
  const n = room.players.length;
  if (n === 0) return 0;
  let i = from;
  let left = steps;
  let guard = 0;
  while (left > 0 && guard < n * steps + 4) {
    i = (i + dir + n) % n;
    guard += 1;
    if (!room.players[i]?.surrendered) left -= 1;
  }
  return i;
}

function replenish(room: Room, rng: Rng) {
  if (room.deck.length > 0) return;
  if (room.discard.length <= 1) return;
  const keep = room.discard[room.discard.length - 1]!;
  const rest = room.discard.slice(0, -1);
  room.discard = [keep];
  room.deck = shuffle(rest, rng);
}

function drawN(room: Room, index: number, n: number, rng: Rng) {
  const player = room.players[index];
  if (!player || player.surrendered) return;
  for (let i = 0; i < n; i += 1) {
    replenish(room, rng);
    const card = room.deck.pop();
    if (!card) break;
    player.hand.push(card);
  }
  if (player.hand.length > 1) player.unoDeclared = false;
}

function pushEvent(room: Room, event: Omit<GameEvent, "id">) {
  room.eventSeq += 1;
  room.events.push({ ...event, id: `e${room.eventSeq}` });
  if (room.events.length > 24) room.events.splice(0, room.events.length - 24);
}

function finish(room: Room, player: Player) {
  room.status = "finished";
  room.phase = "finished";
  room.winnerId = player.id;
  room.pending = null;
  room.catch = null;
  room.drawnCardId = null;
  pushEvent(room, { type: "win", playerId: player.id, name: player.name });
}

function maybeOpenCatch(room: Room, player: Player) {
  if (room.status !== "playing") return;
  if (player.hand.length === 1 && !player.unoDeclared && !player.surrendered) {
    room.catch = { targetId: player.id };
  }
}

/** Closes a catch window when someone other than the target resolves a turn. */
function beginResolve(room: Room, actorId: string) {
  if (room.catch && room.catch.targetId !== actorId) room.catch = null;
}

function yourTurnGuard(room: Room, playerId: string): Fail | Player {
  if (room.status !== "playing") return fail("NOT_ALLOWED");
  const player = playerById(room, playerId);
  if (!player) return fail("NOT_IN_ROOM");
  if (player.surrendered) return fail("NOT_YOUR_TURN");
  const current = currentPlayer(room);
  if (!current || current.id !== playerId) return fail("NOT_YOUR_TURN");
  return player;
}

function applyColored(room: Room, card: Card, rng: Rng) {
  if ("color" in card) room.currentColor = card.color;
  if (card.kind === "number") {
    room.currentIndex = step(room, room.currentIndex, room.direction, 1);
  } else if (card.kind === "skip") {
    room.currentIndex = step(room, room.currentIndex, room.direction, 2);
  } else if (card.kind === "reverse") {
    const count = alive(room).length;
    room.direction = room.direction === 1 ? -1 : 1;
    if (count !== 2) {
      room.currentIndex = step(room, room.currentIndex, room.direction, 1);
    }
  } else if (card.kind === "draw2") {
    const victim = step(room, room.currentIndex, room.direction, 1);
    drawN(room, victim, 2, rng);
    room.currentIndex = step(room, room.currentIndex, room.direction, 2);
  }
  room.phase = "play";
  room.pending = null;
  room.drawnCardId = null;
}

function applyOpening(room: Room, card: Card, rng: Rng) {
  room.discard = [card];
  room.direction = 1;
  room.phase = "play";
  room.pending = null;
  const first = room.currentIndex;
  if (card.kind === "number") {
    room.currentColor = card.color;
    return;
  }
  if (card.kind === "skip") {
    room.currentColor = card.color;
    room.currentIndex = step(room, first, 1, 1);
    return;
  }
  if (card.kind === "reverse") {
    room.currentColor = card.color;
    room.direction = -1;
    if (alive(room).length === 2) {
      room.currentIndex = step(room, first, room.direction, 1);
    }
    return;
  }
  if (card.kind === "draw2") {
    room.currentColor = card.color;
    drawN(room, first, 2, rng);
    room.currentIndex = step(room, first, 1, 1);
    return;
  }
  if (card.kind === "wild") {
    room.currentColor = null;
    room.phase = "chooseColor";
    const who = room.players[first];
    room.pending = {
      playerId: who?.id ?? "",
      cardId: card.id,
      reason: "start",
      resumeDrawn: false,
    };
  }
}

export function beginMatch(
  room: Room,
  rng: Rng = defaultRng,
  opts?: { first?: "zero" | "next"; deck?: Card[] },
): Result {
  if (room.players.length < 2) return fail("NOT_ALLOWED");
  if (room.players.length > 8) return fail("ROOM_FULL");
  const next = clone(room);
  const deck = opts?.deck ? opts.deck.slice() : shuffle(createDeck(), rng);
  next.players = next.players.map((p) => ({
    ...p,
    hand: [],
    unoDeclared: false,
    surrendered: false,
  }));
  for (let round = 0; round < 7; round += 1) {
    for (const player of next.players) {
      const card = deck.pop();
      if (card) player.hand.push(card);
    }
  }
  let opening = deck.pop() ?? null;
  let guard = 0;
  while (opening && opening.kind === "wild4" && guard < 16) {
    deck.push(opening);
    const shuffled = shuffle(deck, rng);
    deck.length = 0;
    deck.push(...shuffled);
    opening = deck.pop() ?? null;
    guard += 1;
  }
  if (opening && opening.kind === "wild4") {
    const idx = deck.findIndex((c) => c.kind !== "wild4");
    if (idx >= 0) {
      const swap = deck[idx]!;
      deck[idx] = opening;
      opening = swap;
    }
  }
  if (!opening) return fail("NOT_ALLOWED");
  next.deck = deck;
  next.status = "playing";
  next.winnerId = null;
  next.catch = null;
  next.drawnCardId = null;
  next.events = [];
  const first =
    opts?.first === "next" ? (next.players.length > 1 ? 1 : 0) : 0;
  next.currentIndex = first;
  applyOpening(next, opening, rng);
  return ok(next);
}

export function playCard(room: Room, playerId: string, cardId: string, rng: Rng = defaultRng): Result {
  const next = clone(room);
  const guarded = yourTurnGuard(next, playerId);
  if ("ok" in guarded) return guarded;
  const player = guarded;
  if (next.phase === "chooseColor" || next.phase === "finished" || next.phase === "lobby") {
    return fail("NOT_YOUR_TURN");
  }
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return fail("CARD_NOT_IN_HAND");
  if (!isCardPlayable(card, playCtx(next, player))) {
    if (card.kind === "wild4") {
      const pile = top(next);
      const stacking = !!pile && (pile.kind === "wild4" || pile.kind === "draw2");
      if (!stacking && next.currentColor && hasColor(player.hand, next.currentColor, card.id)) {
        return fail("DRAW4_NOT_ALLOWED");
      }
    }
    return fail("CARD_NOT_PLAYABLE");
  }
  const fromDrawn = next.phase === "drawn";
  beginResolve(next, playerId);
  player.hand = player.hand.filter((c) => c.id !== cardId);
  next.discard.push(card);
  next.drawnCardId = null;
  if (player.hand.length > 1) player.unoDeclared = false;
  if (player.hand.length === 0) {
    if ("color" in card) next.currentColor = card.color;
    finish(next, player);
    return ok(next);
  }
  if (card.kind === "wild" || card.kind === "wild4") {
    next.phase = "chooseColor";
    next.pending = {
      playerId,
      cardId: card.id,
      reason: "play",
      resumeDrawn: fromDrawn,
    };
    maybeOpenCatch(next, player);
    return ok(next);
  }
  applyColored(next, card, rng);
  maybeOpenCatch(next, player);
  return ok(next);
}

export function chooseColor(room: Room, playerId: string, color: unknown, rng: Rng = defaultRng): Result {
  const next = clone(room);
  if (next.status !== "playing" || next.phase !== "chooseColor" || !next.pending) {
    return fail("NOT_YOUR_TURN");
  }
  if (next.pending.playerId !== playerId) return fail("NOT_YOUR_TURN");
  if (!isColor(color)) return fail("INVALID_COLOR");
  const player = playerById(next, playerId);
  if (!player) return fail("NOT_IN_ROOM");
  const pile = top(next);
  if (!pile) return fail("NOT_ALLOWED");
  next.currentColor = color;
  const reason = next.pending.reason;
  next.pending = null;
  if (reason === "start") {
    next.phase = "play";
    return ok(next);
  }
  if (pile.kind === "wild4") {
    const victim = step(next, next.currentIndex, next.direction, 1);
    drawN(next, victim, 4, rng);
    next.currentIndex = step(next, next.currentIndex, next.direction, 2);
  } else {
    next.currentIndex = step(next, next.currentIndex, next.direction, 1);
  }
  next.phase = "play";
  next.drawnCardId = null;
  maybeOpenCatch(next, player);
  return ok(next);
}

export function cancelColor(room: Room, playerId: string): Result {
  const next = clone(room);
  if (next.phase !== "chooseColor" || !next.pending) return fail("NOT_YOUR_TURN");
  if (next.pending.playerId !== playerId) return fail("NOT_YOUR_TURN");
  if (next.pending.reason === "start") return fail("NOT_ALLOWED");
  const player = playerById(next, playerId);
  if (!player) return fail("NOT_IN_ROOM");
  const pile = top(next);
  if (!pile || pile.id !== next.pending.cardId) return fail("NOT_ALLOWED");
  next.discard.pop();
  player.hand.push(pile);
  if (next.catch?.targetId === playerId) next.catch = null;
  const resume = next.pending.resumeDrawn;
  next.pending = null;
  next.phase = resume ? "drawn" : "play";
  next.drawnCardId = resume ? pile.id : null;
  return ok(next);
}

export function drawCard(room: Room, playerId: string, rng: Rng = defaultRng): Result {
  const next = clone(room);
  const guarded = yourTurnGuard(next, playerId);
  if ("ok" in guarded) return guarded;
  const player = guarded;
  if (next.phase !== "play") return fail("DRAW_NOT_ALLOWED");
  if (playableCards(next, player).length > 0) return fail("DRAW_NOT_ALLOWED");
  beginResolve(next, playerId);
  replenish(next, rng);
  const card = next.deck.pop();
  if (!card) {
    next.currentIndex = step(next, next.currentIndex, next.direction, 1);
    return ok(next);
  }
  player.hand.push(card);
  if (player.hand.length > 1) player.unoDeclared = false;
  if (isCardPlayable(card, { ...playCtx(next, player), phase: "play", drawnCardId: card.id, yourTurn: true })) {
    next.phase = "drawn";
    next.drawnCardId = card.id;
  } else {
    next.phase = "play";
    next.drawnCardId = null;
    next.currentIndex = step(next, next.currentIndex, next.direction, 1);
  }
  return ok(next);
}

export function passTurn(room: Room, playerId: string): Result {
  const next = clone(room);
  const guarded = yourTurnGuard(next, playerId);
  if ("ok" in guarded) return guarded;
  if (next.phase !== "drawn" || !next.drawnCardId) return fail("PASS_NOT_ALLOWED");
  beginResolve(next, playerId);
  next.phase = "play";
  next.drawnCardId = null;
  next.currentIndex = step(next, next.currentIndex, next.direction, 1);
  return ok(next);
}

export function canCallUno(room: Room, player: Player): boolean {
  if (player.surrendered || room.status !== "playing") return false;
  if (player.unoDeclared) return false;
  if (player.hand.length === 2) {
    const current = currentPlayer(room);
    const turn = !!current && current.id === player.id;
    return turn && (room.phase === "play" || room.phase === "drawn" || room.phase === "chooseColor");
  }
  if (player.hand.length === 1) return room.catch?.targetId === player.id;
  return false;
}

export function callUno(room: Room, playerId: string): Result {
  const next = clone(room);
  const player = playerById(next, playerId);
  if (!player) return fail("NOT_IN_ROOM");
  if (!canCallUno(next, player)) return fail("UNO_NOT_ALLOWED");
  player.unoDeclared = true;
  if (next.catch?.targetId === playerId) next.catch = null;
  pushEvent(next, { type: "uno", playerId: player.id, name: player.name });
  return ok(next);
}

export function catchUno(room: Room, playerId: string, rng: Rng = defaultRng): Result {
  const next = clone(room);
  const caller = playerById(next, playerId);
  if (!caller || caller.surrendered) return { ok: true, room };
  const targetId = next.catch?.targetId;
  if (!targetId || targetId === playerId) return { ok: true, room };
  const target = playerById(next, targetId);
  if (!target || target.surrendered || target.hand.length !== 1 || target.unoDeclared) {
    return { ok: true, room };
  }
  const index = next.players.findIndex((p) => p.id === targetId);
  drawN(next, index, 2, rng);
  target.unoDeclared = false;
  next.catch = null;
  pushEvent(next, {
    type: "penalty",
    playerId: target.id,
    name: target.name,
    byId: caller.id,
    byName: caller.name,
  });
  return ok(next);
}

export function giveUp(room: Room, playerId: string): Result {
  const next = clone(room);
  if (next.status !== "playing") return fail("NOT_ALLOWED");
  const player = playerById(next, playerId);
  if (!player || player.surrendered) return fail("NOT_YOUR_TURN");
  const wasCurrent = currentPlayer(next)?.id === playerId;
  if (wasCurrent) beginResolve(next, playerId);
  if (next.pending?.playerId === playerId) {
    const pile = top(next);
    if (pile && pile.id === next.pending.cardId) {
      next.discard.pop();
      player.hand.push(pile);
    }
    next.pending = null;
    next.phase = "play";
  }
  const keep = next.discard.pop();
  next.discard.push(...player.hand);
  if (keep) next.discard.push(keep);
  player.hand = [];
  player.surrendered = true;
  player.unoDeclared = false;
  next.drawnCardId = null;
  if (next.catch?.targetId === playerId) next.catch = null;
  const left = alive(next);
  if (left.length <= 1 && left[0]) {
    finish(next, left[0]);
    return ok(next);
  }
  if (wasCurrent) {
    next.currentIndex = step(next, next.currentIndex, next.direction, 1);
    next.phase = "play";
  }
  return ok(next);
}

export function rematch(room: Room, playerId: string, rng: Rng = defaultRng, anyone = false): Result {
  if (!anyone && playerId !== room.hostId) return fail("NOT_HOST");
  if (room.status === "lobby") return fail("NOT_ALLOWED");
  const next = clone(room);
  next.players = next.players.map((p) => ({
    ...p,
    hand: [],
    unoDeclared: false,
    surrendered: false,
  }));
  next.status = "lobby";
  next.phase = "lobby";
  next.winnerId = null;
  const started = beginMatch(next, rng, { first: anyone ? "zero" : "next" });
  if (!started.ok) return started;
  started.room.chat = room.chat;
  started.room.chatSeq = room.chatSeq;
  started.room.eventSeq = room.eventSeq;
  started.room.hostId = room.hostId;
  return started;
}

export function postChat(room: Room, playerId: string, text: string, at = Date.now()): Result {
  const next = clone(room);
  const player = playerById(next, playerId);
  if (!player) return fail("NOT_IN_ROOM");
  const clean = cleanChat(text);
  if (!clean) return fail("NOT_ALLOWED");
  next.chatSeq += 1;
  next.chat.push({
    id: `m${next.chatSeq}`,
    playerId,
    name: player.name,
    text: clean,
    at,
  });
  if (next.chat.length > 40) next.chat.splice(0, next.chat.length - 40);
  return ok(next);
}

export function addPlayer(room: Room, player: { id: string; name: string }): Result {
  const next = clone(room);
  if (next.status !== "lobby") {
    if (next.players.some((p) => p.id === player.id)) return ok(next);
    return fail("GAME_ALREADY_STARTED");
  }
  const existing = next.players.find((p) => p.id === player.id);
  if (existing) {
    existing.name = player.name;
    return ok(next);
  }
  if (next.players.length >= 8) return fail("ROOM_FULL");
  next.players.push({
    id: player.id,
    name: player.name,
    hand: [],
    unoDeclared: false,
    surrendered: false,
  });
  return ok(next);
}

export function removeLobbyPlayer(room: Room, playerId: string): Result {
  const next = clone(room);
  if (next.status !== "lobby") return fail("NOT_ALLOWED");
  next.players = next.players.filter((p) => p.id !== playerId);
  if (next.players.length === 0) return ok(next);
  if (next.hostId === playerId) next.hostId = next.players[0]!.id;
  return ok(next);
}

function topPaint(room: Room): PersonalView["topPaint"] {
  const pile = top(room);
  if (!pile) return null;
  if (pile.kind === "wild" || pile.kind === "wild4") {
    if (room.pending || !room.currentColor) return "segments";
    return room.currentColor;
  }
  return "color" in pile ? pile.color : null;
}

export function projectView(
  room: Room,
  playerId: string | null,
  online: Record<string, boolean> = {},
): PersonalView {
  const you = playerId ? playerById(room, playerId) : undefined;
  const current = currentPlayer(room);
  const playable = you && room.status === "playing" ? playableCards(room, you) : [];
  const yourTurn = !!you && !!current && current.id === you.id && !you.surrendered && room.status === "playing";
  const choosing = !!you && room.phase === "chooseColor" && room.pending?.playerId === you.id;
  const chooser = room.pending ? playerById(room, room.pending.playerId) : undefined;
  const catchTarget = room.catch ? playerById(room, room.catch.targetId) : undefined;
  const canCatch =
    !!you &&
    !you.surrendered &&
    !!room.catch &&
    room.catch.targetId !== you.id &&
    !!catchTarget &&
    catchTarget.hand.length === 1 &&
    !catchTarget.unoDeclared &&
    room.status === "playing";
  const canUno = !!you && canCallUno(room, you);
  const unoCalledLabel = !!you && you.unoDeclared && you.hand.length <= 2 && !you.surrendered;
  const winner = room.winnerId ? playerById(room, room.winnerId) : undefined;
  return {
    code: room.code,
    status: room.status,
    phase: room.phase,
    you: you
      ? {
          id: you.id,
          name: you.name,
          hand: you.hand.map((c) => ({ ...c })),
          isHost: you.id === room.hostId,
          surrendered: you.surrendered,
          unoDeclared: you.unoDeclared,
        }
      : null,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      cardCount: p.hand.length,
      unoBadge: p.hand.length === 1 && p.unoDeclared,
      surrendered: p.surrendered,
      connected: online[p.id] !== false,
      isHost: p.id === room.hostId,
      isCurrent: !!current && current.id === p.id && room.status === "playing",
      isYou: p.id === playerId,
    })),
    topCard: top(room) ? { ...top(room)! } : null,
    topPaint: topPaint(room),
    currentColor: room.currentColor,
    direction: room.direction,
    deckCount: room.deck.length,
    currentId: current?.id ?? null,
    currentName: current?.name ?? "",
    yourTurn,
    choosingColor: choosing,
    colorChooserId: room.pending?.playerId ?? null,
    colorChooserName: chooser?.name ?? null,
    playableIds: playable.map((c) => c.id),
    canDraw: yourTurn && room.phase === "play" && playable.length === 0 && !choosing,
    canPass: yourTurn && room.phase === "drawn",
    canUno,
    unoCalledLabel,
    canCatch,
    catchTargetId: canCatch ? room.catch!.targetId : null,
    catchTargetName: canCatch ? (catchTarget?.name ?? null) : null,
    canGiveUp: !!you && !you.surrendered && room.status === "playing",
    canCancelColor: choosing && room.pending?.reason === "play",
    canAgain: room.status === "finished" && !!you && you.id === room.hostId,
    canStart: room.status === "lobby" && !!you && you.id === room.hostId && room.players.length >= 2,
    winnerId: room.winnerId,
    winnerName: winner?.name ?? null,
    drawnCardId: yourTurn ? room.drawnCardId : null,
    events: room.events.map((e) => ({ ...e })),
    chat: room.chat.map((m) => ({ ...m })),
    version: room.version,
    playerCount: room.players.length,
  };
}
