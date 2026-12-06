/** Idle time with no move, chat message, or player join. */
export const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;

/** Hard cap measured from the moment the room was created. */
export const ROOM_MAX_TTL_MS = 4 * 60 * 60 * 1000;

/** How often the process walks the in-memory map and drops expired rooms. */
export const ROOM_SWEEP_MS = 5 * 60 * 1000;
