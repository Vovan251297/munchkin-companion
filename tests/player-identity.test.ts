// Доменный фундамент v0.4: локальная идентичность, имя и границы создать партию.
import { describe, expect, it } from "vitest";
import { aggregateProfile } from "../src/model/history";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import {
  STORAGE_KEY,
  createInitialState,
  loadInitialState,
  makeChar,
  persistState,
  type StorageLike,
} from "../src/model/state";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

function memoryStorage(seed: Record<string, string> = {}): StorageLike {
  const mem = new Map(Object.entries(seed));
  return {
    getItem: (key) => mem.get(key) ?? null,
    setItem: (key, value) => void mem.set(key, value),
  };
}

function legacySave() {
  return {
    profiles: [{ id: "p1", name: "Гимли", plays: 12, wins: 4 }],
    characters: [{ ...makeChar("c1", "Гимли", "p1"), level: 7 }],
    selectedProfileId: "p1",
    roomCode: "OLD01",
    partyStarted: true,
    events: [],
    activeTurnId: "c1",
    activeCharacterId: "c1",
    role: "admin",
    adminIndex: 0,
    history: {
      p1: [
        {
          sessionKey: "OLD01:c1",
          profileId: "p1",
          sessionCharacterId: "c1",
          roomCode: "OLD01",
          name: "Гимли",
          archivedAt: 900,
          maxPower: 32,
          fights: 12,
          wins: 8,
          losses: 3,
          escapes: 0,
          otherOutcomes: 0,
          assists: 2,
          stolenGood: 1,
          stolenBad: 2,
          cursesGot: 2,
          cursesThrown: 1,
          bestMargin: 11,
          raceChoices: { Дварф: 8 },
          classChoices: { Воин: 7 },
          comboChoices: { "Дварф + Воин": 5 },
          events: [
            {
              id: "e1",
              time: 500,
              label: "Создана комната",
              actor: "Администратор",
              entity: "party",
              kind: "party",
            },
          ],
        },
      ],
    },
    settings: { winLevel: 18, turnSeconds: 45, fightSeconds: 75 },
  };
}

describe("локальная идентичность игрока", () => {
  it("создаёт UUID и сохраняет его после перезагрузки", () => {
    const state = createInitialState(1_000);
    expect(state.localPlayerId).toMatch(UUID_V4);
    expect(state.lastUsedName).toBe("");

    const storage = memoryStorage();
    persistState(state, storage);
    const loaded = loadInitialState(storage);
    expect(loaded.localPlayerId).toBe(state.localPlayerId);
    expect(loaded.lastUsedName).toBe("");
  });

  it("неразрушающе мигрирует v0.3-сохранение без localPlayerId", () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify(legacySave()),
    });
    const loaded = loadInitialState(storage);

    expect(loaded.localPlayerId).toMatch(UUID_V4);
    expect(loaded.localPlayerId).not.toBe("p1");
    expect(loaded.history[loaded.localPlayerId]).toHaveLength(1);
    expect(loaded.history[loaded.localPlayerId][0].profileId).toBe(loaded.localPlayerId);
    expect(loaded.history[loaded.localPlayerId][0].events[0].label).toBe("Создана комната");
    // Исходный ключ остаётся доступным старым экранам и тестам v0.3.
    expect(loaded.history.p1).toHaveLength(1);
    expect(loaded.history.p1[0].profileId).toBe("p1");
    expect(loaded.history[loaded.localPlayerId][0]).not.toBe(loaded.history.p1[0]);
    expect(loaded.lastUsedName).toBe("Гимли");
  });
});

describe("границы создания партии", () => {
  it("победный уровень ограничен 2–30, смена типа сбрасывает цель", () => {
    const deps = makeDeps();
    let s = createInitialState(1_000);
    expect(s.settings.winLevel).toBe(10);

    s = reduce(s, action.setWinLevel(1), deps);
    expect(s.settings.winLevel).toBe(2);
    s = reduce(s, action.setWinLevel(10), deps);
    expect(s.settings.winLevel).toBe(10);
    s = reduce(s, action.setWinLevel(50), deps);
    expect(s.settings.winLevel).toBe(30);
    expect(reduce(s, action.setWinLevel(Number.NaN), deps)).toBe(s);

    s = reduce(s, action.setEpic(true), deps);
    expect(s.settings.epic).toBe(true);
    expect(s.settings.winLevel).toBe(20);
    s = reduce(s, action.setWinLevel(15), deps);
    expect(s.settings.winLevel).toBe(15);
    s = reduce(s, action.setEpic(false), deps);
    expect(s.settings.epic).toBe(false);
    expect(s.settings.winLevel).toBe(10);
    s = reduce(s, action.setWinLevel(1), deps);
    expect(s.settings.winLevel).toBe(2);
  });

  it("таймеры хода и боя независимо ограничены 10–600 секунд", () => {
    const deps = makeDeps();
    let s = createInitialState(1_000);
    expect(s.settings.turnSeconds).toBe(90);
    expect(s.settings.fightSeconds).toBe(60);

    s = reduce(s, action.setTimerSeconds("turn", 3), deps);
    expect(s.settings.turnSeconds).toBe(10);
    expect(s.settings.fightSeconds).toBe(60);
    s = reduce(s, action.setTimerSeconds("turn", 90), deps);
    expect(s.settings.turnSeconds).toBe(90);
    s = reduce(s, action.setTimerSeconds("turn", 9999), deps);
    expect(s.settings.turnSeconds).toBe(600);
    expect(s.settings.fightSeconds).toBe(60);

    s = reduce(s, action.setTimerSeconds("fight", 3), deps);
    expect(s.settings.fightSeconds).toBe(10);
    expect(s.settings.turnSeconds).toBe(600);
    s = reduce(s, action.setTimerSeconds("fight", 90), deps);
    expect(s.settings.fightSeconds).toBe(90);
    s = reduce(s, action.setTimerSeconds("fight", 9999), deps);
    expect(s.settings.fightSeconds).toBe(600);
    expect(reduce(s, action.setTimerSeconds("fight", Number.NaN), deps)).toBe(s);
  });
});

describe("создание комнаты хостом", () => {
  it("createRoom с именем создаёт одного хоста под localPlayerId", () => {
    const deps = makeDeps();
    const initial = createInitialState(1_000);
    const s = reduce(initial, action.createRoom("  Гимли  "), deps);

    expect(s.screen).toBe("lobby");
    expect(s.role).toBe("admin");
    expect(s.partyStarted).toBe(false);
    expect(s.battle).toBeNull();
    expect(s.curseAcks).toEqual([]);
    expect(s.characters).toHaveLength(1);

    const host = s.characters[0];
    expect(host.name).toBe("Гимли");
    expect(host.profileId).toBe(initial.localPlayerId);
    expect(host).toMatchObject({
      level: 1,
      bonus: 0,
      race: "Человек",
      cls: "Без класса",
      cursed: false,
      halfBlood: false,
      superMunchkin: false,
    });
    expect(s.activeCharacterId).toBe(host.id);
    expect(s.activeTurnId).toBe(host.id);
    expect(s.adminIndex).toBe(0);
    expect(s.selectedProfileId).toBe(s.localPlayerId);
    expect(s.lastUsedName).toBe("Гимли");
    expect(s.events.some((event) => event.label.includes("Создана комната"))).toBe(true);
  });

  it("пустое имя не создаёт комнату и не портит прежнее состояние", () => {
    const deps = makeDeps();
    const before = reduce(createInitialState(1_000), action.createRoom("Гимли"), deps);

    for (const name of ["", "   "]) {
      const rejected = reduce(before, action.createRoom(name), deps);
      expect(rejected.toast).toBe("Введите имя в партии");
      expect(rejected.lastUsedName).toBe("Гимли");
      expect(rejected.roomCode).toBe(before.roomCode);
      expect(rejected.history).toEqual(before.history);
      expect(rejected.characters).toEqual(before.characters);
      expect(rejected.events).toEqual(before.events);
      expect(rejected.screen).toBe(before.screen);
    }
  });

  it("новая партия архивирует прошлую под тем же localPlayerId", () => {
    const deps = makeDeps();
    let s = reduce(createInitialState(1_000), action.createRoom("  Гимли  "), deps);
    const localId = s.localPlayerId;
    const firstHost = s.characters[0];
    s = reduce(s, action.recordEvent("cursesGot", firstHost.id), deps);

    s = reduce(s, action.createRoom("Боромир"), deps);
    expect(s.lastUsedName).toBe("Боромир");
    expect(s.history[localId]).toHaveLength(1);
    expect(s.history[localId][0].name).toBe("Гимли");
    expect(s.characters[0].name).toBe("Боромир");
    expect(s.characters[0].profileId).toBe(localId);

    const withCurrent = aggregateProfile(s.history, localId, {
      character: s.characters[0],
      roomCode: s.roomCode,
    });
    expect(withCurrent.sessions).toBe(2);
    expect(withCurrent.cursesGot).toBe(1);

    s = reduce(s, action.createRoom("Боромир"), deps);
    expect(s.history[localId]).toHaveLength(2);
    expect(aggregateProfile(s.history, localId).sessions).toBe(2);
    expect(aggregateProfile(s.history, localId).cursesGot).toBe(1);
  });
});
