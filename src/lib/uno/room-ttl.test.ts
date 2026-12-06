import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ROOM_IDLE_TTL_MS, ROOM_MAX_TTL_MS } from "./config.ts";
import { emptyRoom } from "./engine.ts";
import {
  consumeRoomExpired,
  expireRoom,
  getHeld,
  insertRoom,
  resetRoomsForTests,
  sweep,
  touchActivity,
} from "./room-memory.ts";
import { isRoomExpired, roomDeadline } from "./room-ttl.ts";

const minute = { idleMs: 60_000, maxMs: 4 * 60_000 };

describe("room ttl", () => {
  it("expires at whichever limit comes first", () => {
    const clock = { createdAt: 0, lastActivityAt: 0 };
    assert.equal(roomDeadline(clock, minute), 60_000);
    assert.equal(isRoomExpired(clock, 59_999, minute), false);
    assert.equal(isRoomExpired(clock, 60_000, minute), true);

    const busy = { createdAt: 0, lastActivityAt: 3 * 60_000 };
    assert.equal(roomDeadline(busy, minute), 4 * 60_000);
    assert.equal(isRoomExpired(busy, 4 * 60_000 - 1, minute), false);
    assert.equal(isRoomExpired(busy, 4 * 60_000, minute), true);
  });

  it("uses the real 2h idle and 4h max constants", () => {
    assert.equal(ROOM_IDLE_TTL_MS, 2 * 60 * 60 * 1000);
    assert.equal(ROOM_MAX_TTL_MS, 4 * 60 * 60 * 1000);
    const createdAt = 1_000;
    assert.equal(
      isRoomExpired({ createdAt, lastActivityAt: createdAt }, createdAt + ROOM_IDLE_TTL_MS),
      true,
    );
    assert.equal(
      isRoomExpired(
        { createdAt, lastActivityAt: createdAt + ROOM_IDLE_TTL_MS },
        createdAt + ROOM_MAX_TTL_MS,
      ),
      true,
    );
  });
});

describe("room memory", () => {
  afterEach(() => {
    resetRoomsForTests();
  });

  it("drops an idle room after one minute when the limits say so, and frees the code", () => {
    const host = { id: "player_one", name: "Оля", hand: [], unoDeclared: false, surrendered: false };
    const room = emptyRoom("AB12", host);
    assert.equal(
      insertRoom({ room, presence: {}, createdAt: 0, lastActivityAt: 0 }),
      true,
    );
    assert.deepEqual(sweep(59_999, minute), []);
    assert.ok(getHeld("AB12"));
    assert.deepEqual(sweep(60_000, minute), ["AB12"]);
    assert.equal(getHeld("AB12"), undefined);
    assert.equal(consumeRoomExpired("AB12", "player_one"), true);
    assert.equal(consumeRoomExpired("AB12", "player_one"), false);
    assert.equal(insertRoom({ room, presence: {}, createdAt: 61_000, lastActivityAt: 61_000 }), true);
  });

  it("a move refreshes idle time but not the max age", () => {
    const host = { id: "player_one", name: "Оля", hand: [], unoDeclared: false, surrendered: false };
    insertRoom({
      room: emptyRoom("CD34", host),
      presence: {},
      createdAt: 0,
      lastActivityAt: 0,
    });
    touchActivity("CD34", 50_000);
    assert.deepEqual(sweep(50_000 + 60_000 - 1, minute), []);
    assert.deepEqual(sweep(4 * 60_000, minute), ["CD34"]);
  });

  it("expire keeps no cards or chat, only a one-shot notice", () => {
    const host = { id: "player_one", name: "Оля", hand: [], unoDeclared: false, surrendered: false };
    const room = emptyRoom("EF56", host);
    room.chat = [{ id: "m1", playerId: host.id, name: host.name, text: "привіт", at: 1 }];
    insertRoom({ room, presence: { player_one: 1 }, createdAt: 1, lastActivityAt: 1 });
    expireRoom("EF56", 2);
    assert.equal(getHeld("EF56"), undefined);
    assert.equal(consumeRoomExpired("EF56", "player_one"), true);
    assert.equal(consumeRoomExpired("EF56", "someone_else"), false);
  });
});
