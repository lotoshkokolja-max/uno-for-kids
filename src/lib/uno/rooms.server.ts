import { z } from "zod";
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
  isColor,
  passTurn,
  playCard,
  postChat,
  projectView,
  rematch,
  removeLobbyPlayer,
  type PersonalView,
  type Room,
} from "./engine";
import {
  consumeRoomExpired,
  ensureSweepTimer,
  expireRoom,
  forgetRoom,
  getHeld,
  hasCode,
  insertRoom,
  saveHeld,
  sweep,
  touchActivity,
  touchPresence,
  watchRoom,
  type HeldRoom,
} from "./room-memory";
import { isRoomExpired } from "./room-ttl";

const STALE_MS = 20_000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PLAYER = z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/);
const CODE = z.string().regex(/^[A-Z0-9]{4,6}$/);

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), playerId: PLAYER, name: z.string().max(40) }),
  z.object({ action: z.literal("join"), playerId: PLAYER, name: z.string().max(40), code: z.string().max(12) }),
  z.object({ action: z.literal("poll"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("leave"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("start"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("play"), playerId: PLAYER, code: z.string().max(12), cardId: z.string().max(40) }),
  z.object({ action: z.literal("chooseColor"), playerId: PLAYER, code: z.string().max(12), color: z.string() }),
  z.object({ action: z.literal("cancelColor"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("draw"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("pass"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("uno"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("catch"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("giveUp"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("again"), playerId: PLAYER, code: z.string().max(12) }),
  z.object({ action: z.literal("chat"), playerId: PLAYER, code: z.string().max(12), text: z.string().max(120) }),
]);

const locks = new Map<string, Promise<unknown>>();

function withLock<T>(code: string, fn: () => T): Promise<T> {
  const prev = locks.get(code) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(
    code,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function normalizeCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return CODE.safeParse(code).success ? code : null;
}

function onlineOf(room: Room, presence: Record<string, number>, now = Date.now()): Record<string, boolean> {
  const online: Record<string, boolean> = {};
  for (const player of room.players) online[player.id] = now - (presence[player.id] ?? 0) < STALE_MS;
  return online;
}

function viewOf(room: Room, playerId: string, presence: Record<string, number>): PersonalView {
  return projectView(room, playerId, onlineOf(room, presence));
}

function expiredBody() {
  return json({ ok: false, error: "ROOM_EXPIRED", event: "roomExpired" }, 410);
}

function notFound() {
  return json({ ok: false, error: "ROOM_NOT_FOUND" }, 404);
}

/** Drop the room if its clock has run out. Polling does not keep it alive. */
function holdOrExpire(code: string, now: number): HeldRoom | "expired" | "missing" {
  const held = getHeld(code);
  if (!held) return "missing";
  if (!isRoomExpired(held, now)) return held;
  expireRoom(code, now);
  locks.delete(code);
  return "expired";
}

function randomCode(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

function update(
  code: string,
  playerId: string,
  activity: boolean,
  fn: (room: Room) => { ok: true; room: Room } | { ok: false; error: string },
) {
  return withLock(code, () => {
    const now = Date.now();
    sweep(now);
    const held = getHeld(code);
    if (!held || isRoomExpired(held, now)) {
      if (held) {
        expireRoom(code, now);
        locks.delete(code);
      }
      if (consumeRoomExpired(code, playerId)) return expiredBody();
      return notFound();
    }
    const result = fn(held.room);
    if (!result.ok) {
      if (held.room.players.some((player) => player.id === playerId)) touchPresence(code, playerId, now);
      const latest = getHeld(code) ?? held;
      return json({
        ok: false,
        error: result.error,
        view: viewOf(latest.room, playerId, latest.presence),
      });
    }
    if (result.room.players.length === 0) {
      forgetRoom(code);
      locks.delete(code);
      return json({ ok: true, empty: true });
    }
    const next: HeldRoom = {
      room: result.room,
      presence: { ...held.presence, [playerId]: now },
      createdAt: held.createdAt,
      lastActivityAt: activity ? now : held.lastActivityAt,
    };
    saveHeld(next);
    watchRoom(code, playerId);
    return json({ ok: true, view: viewOf(next.room, playerId, next.presence) });
  });
}

ensureSweepTimer();

export async function handleUnoRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "NOT_ALLOWED" }, 405);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "NOT_ALLOWED" }, 400);
  }
  const parsed = actionSchema.safeParse(payload);
  if (!parsed.success) return json({ ok: false, error: "NOT_ALLOWED" }, 400);
  const msg = parsed.data;
  try {
    ensureSweepTimer();
    if (msg.action === "create") {
      const name = cleanName(msg.name);
      if (!name) return json({ ok: false, error: "NAME_REQUIRED" }, 400);
      const now = Date.now();
      sweep(now);
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const code = randomCode();
        if (hasCode(code)) continue;
        const room = emptyRoom(code, {
          id: msg.playerId,
          name,
          hand: [],
          unoDeclared: false,
          surrendered: false,
        });
        const held: HeldRoom = {
          room,
          presence: { [msg.playerId]: now },
          createdAt: now,
          lastActivityAt: now,
        };
        if (!insertRoom(held)) continue;
        watchRoom(code, msg.playerId);
        return json({ ok: true, code, view: viewOf(room, msg.playerId, held.presence) });
      }
      return json({ ok: false, error: "NOT_ALLOWED" }, 500);
    }

    const code = normalizeCode(msg.code);
    if (!code) return notFound();

    if (msg.action === "poll") {
      const now = Date.now();
      sweep(now);
      const state = holdOrExpire(code, now);
      if (state === "expired" || state === "missing") {
        return consumeRoomExpired(code, msg.playerId) ? expiredBody() : notFound();
      }
      if (!state.room.players.some((player) => player.id === msg.playerId)) {
        return json({ ok: false, error: "NOT_IN_ROOM" }, 403);
      }
      touchPresence(code, msg.playerId, now);
      watchRoom(code, msg.playerId);
      const held = getHeld(code) ?? state;
      return json({ ok: true, view: viewOf(held.room, msg.playerId, held.presence) });
    }

    if (msg.action === "join") {
      const name = cleanName(msg.name);
      if (!name) return json({ ok: false, error: "NAME_REQUIRED" }, 400);
      const now = Date.now();
      sweep(now);
      const state = holdOrExpire(code, now);
      if (state === "expired" || state === "missing") {
        consumeRoomExpired(code, msg.playerId);
        return notFound();
      }
      return update(code, msg.playerId, true, (room) => addPlayer(room, { id: msg.playerId, name }));
    }

    if (msg.action === "leave") return update(code, msg.playerId, false, (room) => removeLobbyPlayer(room, msg.playerId));
    if (msg.action === "start") {
      return update(code, msg.playerId, true, (room) => {
        if (room.hostId !== msg.playerId) return { ok: false, error: "NOT_HOST" };
        if (room.status !== "lobby") return { ok: false, error: "GAME_ALREADY_STARTED" };
        return beginMatch(room, undefined, { first: "next" });
      });
    }
    if (msg.action === "play") return update(code, msg.playerId, true, (room) => playCard(room, msg.playerId, msg.cardId));
    if (msg.action === "chooseColor") {
      return update(code, msg.playerId, true, (room) =>
        isColor(msg.color) ? chooseColor(room, msg.playerId, msg.color) : { ok: false, error: "INVALID_COLOR" },
      );
    }
    if (msg.action === "cancelColor") return update(code, msg.playerId, true, (room) => cancelColor(room, msg.playerId));
    if (msg.action === "draw") return update(code, msg.playerId, true, (room) => drawCard(room, msg.playerId));
    if (msg.action === "pass") return update(code, msg.playerId, true, (room) => passTurn(room, msg.playerId));
    if (msg.action === "uno") return update(code, msg.playerId, true, (room) => callUno(room, msg.playerId));
    if (msg.action === "catch") return update(code, msg.playerId, true, (room) => catchUno(room, msg.playerId));
    if (msg.action === "giveUp") return update(code, msg.playerId, true, (room) => giveUp(room, msg.playerId));
    if (msg.action === "again") return update(code, msg.playerId, true, (room) => rematch(room, msg.playerId, undefined, false));
    return update(code, msg.playerId, true, (room) => postChat(room, msg.playerId, msg.text));
  } catch (error) {
    console.error("[uno] request failed", error instanceof Error ? error.message : "error");
    return json({ ok: false, error: "NOT_ALLOWED" }, 500);
  }
}
