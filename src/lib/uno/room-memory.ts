import type { Room } from "./engine.ts";
import { ROOM_SWEEP_MS } from "./config.ts";
import { isRoomExpired, type TtlLimits } from "./room-ttl.ts";

export interface HeldRoom {
  room: Room;
  presence: Record<string, number>;
  createdAt: number;
  lastActivityAt: number;
}

interface ExpiredNotice {
  ids: Set<string>;
  at: number;
}

interface UnoMemory {
  rooms: Map<string, HeldRoom>;
  /** Player ids still owed a roomExpired event. Not a saved match. */
  pending: Map<string, ExpiredNotice>;
  /** Player ids currently polling a code. Cleared when the room is dropped. */
  watchers: Map<string, Set<string>>;
  timer?: ReturnType<typeof setInterval>;
}

const NOTICE_MS = 15 * 60 * 1000;

const globalRef = globalThis as typeof globalThis & { __unoMemory__?: UnoMemory };

function memory(): UnoMemory {
  globalRef.__unoMemory__ ??= { rooms: new Map(), pending: new Map(), watchers: new Map() };
  return globalRef.__unoMemory__;
}

export function getHeld(code: string): HeldRoom | undefined {
  return memory().rooms.get(code);
}

export function hasCode(code: string): boolean {
  const mem = memory();
  return mem.rooms.has(code) || mem.pending.has(code);
}

export function insertRoom(held: HeldRoom): boolean {
  const mem = memory();
  if (mem.rooms.has(held.room.code) || mem.pending.has(held.room.code)) return false;
  mem.rooms.set(held.room.code, held);
  return true;
}

export function saveHeld(held: HeldRoom): void {
  memory().rooms.set(held.room.code, held);
}

/** Drop a room the players left on purpose. No expiry event, nothing kept. */
export function forgetRoom(code: string): void {
  const mem = memory();
  mem.rooms.delete(code);
  mem.watchers.delete(code);
}

export function touchPresence(code: string, playerId: string, now: number): void {
  const held = memory().rooms.get(code);
  if (!held) return;
  held.presence = { ...held.presence, [playerId]: now };
}

export function touchActivity(code: string, now: number): void {
  const held = memory().rooms.get(code);
  if (!held) return;
  held.lastActivityAt = now;
}

export function watchRoom(code: string, playerId: string): void {
  const mem = memory();
  const set = mem.watchers.get(code) ?? new Set<string>();
  set.add(playerId);
  mem.watchers.set(code, set);
}

/**
 * Delete the room, drop its pollers, and remember who should hear `roomExpired`.
 * Cards, chat, and the roster object are not kept.
 */
export function expireRoom(code: string, now: number): void {
  const mem = memory();
  const held = mem.rooms.get(code);
  if (!held) return;
  const ids = new Set(held.room.players.map((player) => player.id));
  for (const id of mem.watchers.get(code) ?? []) ids.add(id);
  mem.rooms.delete(code);
  mem.watchers.delete(code);
  if (ids.size > 0) mem.pending.set(code, { ids, at: now });
}

export function consumeRoomExpired(code: string, playerId: string): boolean {
  const mem = memory();
  const notice = mem.pending.get(code);
  if (!notice?.ids.has(playerId)) return false;
  notice.ids.delete(playerId);
  if (notice.ids.size === 0) mem.pending.delete(code);
  return true;
}

/** Returns codes that were dropped. */
export function sweep(now = Date.now(), limits?: TtlLimits): string[] {
  const mem = memory();
  const dropped: string[] = [];
  for (const [code, held] of mem.rooms) {
    if (!isRoomExpired(held, now, limits)) continue;
    expireRoom(code, now);
    dropped.push(code);
  }
  for (const [code, notice] of mem.pending) {
    if (notice.ids.size === 0 || now - notice.at > NOTICE_MS) mem.pending.delete(code);
  }
  return dropped;
}

export function ensureSweepTimer(): void {
  const mem = memory();
  if (mem.timer) return;
  const timer = setInterval(() => {
    sweep();
  }, ROOM_SWEEP_MS);
  timer.unref?.();
  mem.timer = timer;
}

export function resetRoomsForTests(): void {
  const mem = memory();
  if (mem.timer) clearInterval(mem.timer);
  globalRef.__unoMemory__ = { rooms: new Map(), pending: new Map(), watchers: new Map() };
}
