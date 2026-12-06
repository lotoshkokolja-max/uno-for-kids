import { ROOM_IDLE_TTL_MS, ROOM_MAX_TTL_MS } from "./config.ts";

export interface RoomClock {
  createdAt: number;
  lastActivityAt: number;
}

export interface TtlLimits {
  idleMs: number;
  maxMs: number;
}

/** Earlier of “idle since the last real action” and “max age since creation”. */
export function roomDeadline(clock: RoomClock, limits?: TtlLimits): number {
  const idleMs = limits?.idleMs ?? ROOM_IDLE_TTL_MS;
  const maxMs = limits?.maxMs ?? ROOM_MAX_TTL_MS;
  return Math.min(clock.createdAt + maxMs, clock.lastActivityAt + idleMs);
}

export function isRoomExpired(clock: RoomClock, now: number, limits?: TtlLimits): boolean {
  return now >= roomDeadline(clock, limits);
}
