import { describe, expect, it } from "vitest";
import { HUMAN, NO_CLASS } from "../src/model/constants";
import {
  aggregateProfile,
  archiveCharacters,
  archiveSession,
  makeSessionKey,
} from "../src/model/history";
import { makeChar } from "../src/model/state";
import type { SessionCharacter } from "../src/model/types";

function played(
  id: string,
  profileId: string,
  name: string,
  overrides: Partial<SessionCharacter> = {},
): SessionCharacter {
  return Object.assign(makeChar(id, name, profileId), overrides);
}

describe("makeSessionKey", () => {
  it("is stable per room and session character", () => {
    expect(makeSessionKey("R1", "c1")).toBe("R1:c1");
    expect(makeSessionKey("R1", "c1")).toBe(makeSessionKey("R1", "c1"));
    expect(makeSessionKey("R1", "c1")).not.toBe(makeSessionKey("R2", "c1"));
    expect(makeSessionKey("R1", "c1")).not.toBe(makeSessionKey("R1", "c2"));
  });
});

describe("archiveSession", () => {
  it("preserves finalized statistics and identity in the profile history", () => {
    const character = played("c1", "p1", "Гимли", {
      maxPower: 32,
      fights: 12,
      wins: 8,
      losses: 3,
      escapes: 1,
      otherOutcomes: 2,
      assists: 4,
      stolenGood: 5,
      stolenBad: 6,
      cursesGot: 7,
      cursesThrown: 8,
      bestMargin: -2,
      raceChoices: { Дварф: 8 },
      classChoices: { Воин: 7 },
      comboChoices: { "Дварф + Воин": 5 },
    });

    const history = archiveSession({}, character, { roomCode: "7F3K9", archivedAt: 1000 });
    const entry = history.p1[0];

    expect(entry).toMatchObject({
      sessionKey: "7F3K9:c1",
      profileId: "p1",
      sessionCharacterId: "c1",
      roomCode: "7F3K9",
      name: "Гимли",
      archivedAt: 1000,
      maxPower: 32,
      fights: 12,
      wins: 8,
      losses: 3,
      escapes: 1,
      otherOutcomes: 2,
      assists: 4,
      stolenGood: 5,
      stolenBad: 6,
      cursesGot: 7,
      cursesThrown: 8,
      bestMargin: -2,
    });
    expect(entry.raceChoices).toEqual({ Дварф: 8 });
    expect(entry.classChoices).toEqual({ Воин: 7 });
    expect(entry.comboChoices).toEqual({ "Дварф + Воин": 5 });
  });

  it("copies choice maps so later character edits do not rewrite the archive", () => {
    const character = played("c1", "p1", "Гимли", {
      raceChoices: { Дварф: 2 },
      classChoices: { Воин: 1 },
      comboChoices: { "Дварф + Воин": 1 },
    });
    const history = archiveSession({}, character, { roomCode: "R1", archivedAt: 1 });
    const entry = history.p1[0];

    character.name = "Другое имя";
    character.raceChoices["Дварф"] = 99;
    character.classChoices["Воин"] = 99;
    character.comboChoices["Дварф + Воин"] = 99;

    expect(entry.name).toBe("Гимли");
    expect(entry.raceChoices).toEqual({ Дварф: 2 });
    expect(entry.classChoices).toEqual({ Воин: 1 });
    expect(entry.comboChoices).toEqual({ "Дварф + Воин": 1 });
  });

  it("does not duplicate the same room session", () => {
    const character = played("c1", "p1", "Гимли");
    const once = archiveSession({}, character, { roomCode: "R1", archivedAt: 1 });
    const twice = archiveSession(once, character, { roomCode: "R1", archivedAt: 2 });

    expect(twice).toBe(once);
    expect(twice.p1).toHaveLength(1);
    expect(twice.p1[0].archivedAt).toBe(1);
  });

  it("archives the same profile separately in another room", () => {
    const character = played("c1", "p1", "Гимли");
    const history = archiveCharacters(
      {},
      [character],
      { roomCode: "R1", archivedAt: 1 },
    );
    const next = archiveSession(history, character, { roomCode: "R2", archivedAt: 2 });

    expect(next.p1).toHaveLength(2);
    expect(next.p1.map((entry) => entry.sessionKey)).toEqual(["R1:c1", "R2:c1"]);
  });

  it("does not mutate the input history", () => {
    const first = played("c1", "p1", "Гимли");
    const second = played("c2", "p2", "Лютик");
    const history = archiveSession({}, first, { roomCode: "R1", archivedAt: 1 });
    const before = structuredClone(history);

    archiveSession(history, second, { roomCode: "R1", archivedAt: 2 });

    expect(history).toEqual(before);
  });
});

describe("archiveCharacters", () => {
  it("puts each participant into their own profile", () => {
    const first = played("c1", "p1", "Гимли");
    const second = played("c2", "p2", "Лютик");

    const history = archiveCharacters({}, [first, second], {
      roomCode: "R1",
      archivedAt: 10,
    });

    expect(Object.keys(history).sort()).toEqual(["p1", "p2"]);
    expect(history.p1[0].sessionCharacterId).toBe("c1");
    expect(history.p2[0].sessionCharacterId).toBe("c2");
  });

  it("is idempotent when the same room is archived twice", () => {
    const first = played("c1", "p1", "Гимли");
    const second = played("c2", "p2", "Лютик");
    const once = archiveCharacters({}, [first, second], {
      roomCode: "R1",
      archivedAt: 1,
    });
    const twice = archiveCharacters(once, [first, second], {
      roomCode: "R1",
      archivedAt: 2,
    });

    expect(twice.p1).toHaveLength(1);
    expect(twice.p2).toHaveLength(1);
    expect(twice.p1[0].archivedAt).toBe(1);
  });
});

describe("aggregateProfile", () => {
  it("returns an empty summary for an unknown profile", () => {
    const summary = aggregateProfile({}, "p1");

    expect(summary).toMatchObject({
      profileId: "p1",
      sessions: 0,
      fights: 0,
      wins: 0,
      maxPower: 0,
      bestMargin: null,
    });
    expect(summary.choices).toEqual({ race: {}, class: {}, combo: {} });
    expect(summary.favorites).toEqual({ race: null, class: null, combo: null });
  });

  it("accumulates counts and max power across sessions", () => {
    const character = played("c1", "p1", "Гимли", {
      maxPower: 20,
      fights: 5,
      wins: 3,
      losses: 1,
      escapes: 1,
      assists: 2,
      stolenGood: 1,
      stolenBad: 1,
      cursesGot: 2,
      cursesThrown: 1,
      bestMargin: 4,
    });
    const history = archiveSession({}, character, { roomCode: "R1", archivedAt: 1 });

    Object.assign(character, {
      maxPower: 25,
      fights: 3,
      wins: 1,
      losses: 2,
      escapes: 0,
      otherOutcomes: 1,
      assists: 1,
      stolenGood: 0,
      stolenBad: 2,
      cursesGot: 1,
      cursesThrown: 3,
      bestMargin: -2,
    });
    const full = archiveSession(history, character, { roomCode: "R2", archivedAt: 2 });

    expect(aggregateProfile(full, "p1")).toMatchObject({
      profileId: "p1",
      sessions: 2,
      fights: 8,
      wins: 4,
      losses: 3,
      escapes: 1,
      otherOutcomes: 1,
      assists: 3,
      stolenGood: 1,
      stolenBad: 3,
      cursesGot: 3,
      cursesThrown: 4,
      maxPower: 25,
      bestMargin: 4,
    });
  });

  it("includes the current session once and ignores another profile", () => {
    const character = played("c1", "p1", "Гимли", { fights: 2, wins: 1 });
    const history = archiveSession({}, character, { roomCode: "R1", archivedAt: 1 });

    const sameRoom = aggregateProfile(history, "p1", { character, roomCode: "R1" });
    expect(sameRoom.sessions).toBe(1);
    expect(sameRoom.fights).toBe(2);

    const next = played("c2", "p1", "Гимли", { fights: 1, maxPower: 30 });
    const nextRoom = aggregateProfile(history, "p1", { character: next, roomCode: "R2" });
    expect(nextRoom.sessions).toBe(2);
    expect(nextRoom.fights).toBe(3);
    expect(nextRoom.maxPower).toBe(30);

    const foreign = played("c9", "p2", "Чужой", { fights: 9 });
    const ignored = aggregateProfile(history, "p1", { character: foreign, roomCode: "R3" });
    expect(ignored.sessions).toBe(1);
    expect(ignored.fights).toBe(2);
  });

  it("keeps the best winning margin signed and ignores sessions without wins", () => {
    const first = played("a", "p1", "A", { wins: 2, bestMargin: -3 });
    const second = played("b", "p1", "B", { wins: 1, bestMargin: -1 });
    const noWins = played("c", "p1", "C", { wins: 0, bestMargin: 10 });
    const history = archiveCharacters({}, [first, second, noWins], {
      roomCode: "R1",
      archivedAt: 1,
    });

    expect(aggregateProfile(history, "p1").bestMargin).toBe(-1);

    const lossesOnly = played("d", "p2", "D", { wins: 0, bestMargin: 9 });
    const lossesHistory = archiveSession({}, lossesOnly, { roomCode: "R1", archivedAt: 1 });
    expect(aggregateProfile(lossesHistory, "p2").bestMargin).toBeNull();
  });

  it("counts recorded choices, including a deliberate Human after Elf", () => {
    // v0.2 пишет счётчик только при подтверждённой смене значения,
    // поэтому «Человек» после «Эльфа» — такой же реальный выбор, как и «Дварф».
    const first = played("a", "p1", "A", {
      raceChoices: { [HUMAN]: 4, Дварф: 2, Эльф: 1 },
      classChoices: { [NO_CLASS]: 3, Воин: 2 },
      comboChoices: {
        [HUMAN]: 4,
        [`${HUMAN} + ${NO_CLASS}`]: 2,
        [`${HUMAN} + Воин`]: 2,
        "Дварф + Воин": 1,
      },
    });
    const second = played("b", "p1", "B", {
      raceChoices: { Дварф: 3, [HUMAN]: 1 },
      classChoices: { Воин: 1, [NO_CLASS]: 1 },
      comboChoices: { "Дварф + Воин": 2 },
    });
    const history = archiveCharacters({}, [first, second], {
      roomCode: "R1",
      archivedAt: 1,
    });

    const summary = aggregateProfile(history, "p1");

    expect(summary.sessions).toBe(2);
    expect(summary.choices.race).toEqual({ Дварф: 5, [HUMAN]: 5, Эльф: 1 });
    expect(summary.choices.class).toEqual({ [NO_CLASS]: 4, Воин: 3 });
    expect(summary.choices.combo).toEqual({
      [HUMAN]: 4,
      [`${HUMAN} + ${NO_CLASS}`]: 2,
      [`${HUMAN} + Воин`]: 2,
      "Дварф + Воин": 3,
    });
    expect(summary.favorites.race).toEqual({ values: ["Дварф", HUMAN].sort(), count: 5 });
    expect(summary.favorites.class).toEqual({ values: [NO_CLASS], count: 4 });
    expect(summary.favorites.combo).toEqual({ values: [HUMAN], count: 4 });
  });

  it("returns every tied favorite and null when there were no real choices", () => {
    const tied = played("a", "p1", "A", {
      raceChoices: { Дварф: 2, Эльф: 2, Орк: 1 },
      classChoices: { Воин: 2, Вор: 2 },
      comboChoices: { "Дварф + Воин": 1, "Эльф + Вор": 1 },
    });
    const history = archiveSession({}, tied, { roomCode: "R1", archivedAt: 1 });
    const summary = aggregateProfile(history, "p1");

    expect(summary.favorites.race?.count).toBe(2);
    expect(summary.favorites.race?.values).toEqual(
      expect.arrayContaining(["Дварф", "Эльф"]),
    );
    expect(summary.favorites.race?.values).toHaveLength(2);

    expect(summary.favorites.class?.values).toEqual(
      expect.arrayContaining(["Воин", "Вор"]),
    );
    expect(summary.favorites.combo?.values).toEqual(
      expect.arrayContaining(["Дварф + Воин", "Эльф + Вор"]),
    );

    const plain = makeChar("p", "Простой", "p2");
    const plainHistory = archiveSession({}, plain, { roomCode: "R1", archivedAt: 1 });
    const plainSummary = aggregateProfile(plainHistory, "p2");

    expect(plainSummary.choices).toEqual({ race: {}, class: {}, combo: {} });
    expect(plainSummary.favorites).toEqual({ race: null, class: null, combo: null });
  });

  it("does not mutate the archived history or the current snapshot", () => {
    const character = played("c1", "p1", "Гимли", {
      raceChoices: { Дварф: 2 },
      classChoices: { Воин: 1 },
      comboChoices: { "Дварф + Воин": 1 },
    });
    const history = archiveSession({}, character, { roomCode: "R1", archivedAt: 1 });
    const historyBefore = structuredClone(history);
    const characterBefore = structuredClone(character);

    const summary = aggregateProfile(history, "p1", { character, roomCode: "R2" });
    summary.choices.race["Дварф"] = 999;

    expect(history).toEqual(historyBefore);
    expect(character).toEqual(characterBefore);
    expect(history.p1[0].raceChoices).toEqual({ Дварф: 2 });
  });
});
