import { describe, expect, it } from "vitest";
import { aggregateProfile } from "../src/model/history";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import {
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  createInitialState,
  findChar,
  loadInitialState,
  persistState,
  type StorageLike,
} from "../src/model/state";

class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function makeDeps(): ReducerDeps {
  let ids = 0;
  let ticks = 0;
  return {
    now: () => 1_000 + ++ticks,
    random: () => 0.5,
    newId: () => `id-${++ids}`,
  };
}

function legacyCharacter() {
  return {
    id: "c1",
    profileId: "p1",
    name: "Гимли",
    level: 7,
    bonus: 11,
    gender: "Мужской",
    race: "Дварф",
    cls: "Воин",
    halfBlood: false,
    superMunchkin: false,
    curseNext: false,
    curseAlways: false,
    dead: false,
    maxPower: 32,
    fights: 12,
    wins: 8,
    losses: 3,
    // v0.2 не знал про побеги и «иные исходы» — поля должны стать нулями.
    assists: 2,
    stolenGood: 1,
    stolenBad: 2,
    cursesGot: 2,
    cursesThrown: 1,
    bestMargin: 11,
    raceChoices: { Дварф: 8, Эльф: 2 },
    classChoices: { Воин: 7 },
    comboChoices: { "Дварф + Воин": 5 },
  };
}

describe("profile continuity across rooms", () => {
  it("archives once, survives reload, and keeps a deliberate Human choice after Elf", () => {
    const deps = makeDeps();
    let state = createInitialState(5_000);
    // Чистый профиль без унаследованных счётчиков выбора.
    state = reduce(state, action.createProfile("Новый"), deps);
    const profileId = state.selectedProfileId;
    const seedChar = state.characters.find((c) => c.profileId === profileId)!;

    state = reduce(state, action.setRace(seedChar.id, "Эльф"), deps);
    state = reduce(state, action.setRace(seedChar.id, "Человек"), deps);

    // Новая комната архивирует демо-партию до сброса участников.
    const room2 = reduce(state, action.createRoom(), deps);
    expect(room2.history[profileId]).toHaveLength(1);
    const seedEntry = room2.history[profileId][0];
    expect(seedEntry.roomCode).toBe("7F3K9");
    expect(seedEntry.sessionKey).toBe(`7F3K9:${seedChar.id}`);
    expect(seedEntry.raceChoices).toEqual({ Эльф: 1, Человек: 1 });
    expect(seedEntry.events.length).toBeGreaterThan(0);
    expect(seedEntry.events.some((event) => event.label.includes("Человек"))).toBe(true);
    expect(room2.events).toHaveLength(1);
    expect(room2.characters.every((c) => c.id !== seedChar.id)).toBe(true);
    expect(room2.roomCode).not.toBe("7F3K9");
    expect(room2.profiles.find((p) => p.id === profileId)!.plays).toBe(1);

    // Повторный старт ничего не создаёт и не задваивает участие.
    const started = reduce(room2, action.startParty(), deps);
    expect(started.partyStarted).toBe(true);
    const repeated = reduce(started, action.startParty(), deps);
    expect(repeated).toBe(started);

    // Сохранение/перезагрузка сохраняет историю и активную сессию.
    const storage = new MemoryStorage();
    persistState(started, storage);
    const reloaded = loadInitialState(storage);
    expect(reloaded.history[profileId]).toEqual(room2.history[profileId]);
    expect(reloaded.history[profileId][0].events).toEqual(seedEntry.events);

    // Следующая комната архивирует уже эту сессию, не сталкиваясь ключами.
    const room3 = reduce(reloaded, action.createRoom(), deps);
    expect(room3.history[profileId]).toHaveLength(2);
    const sessionKeys = room3.history[profileId].map((entry) => entry.sessionKey);
    expect(new Set(sessionKeys).size).toBe(2);
    expect(room3.history[profileId].every((entry) => entry.roomCode !== room3.roomCode)).toBe(true);

    const room2Entry = room3.history[profileId].find((entry) => entry.roomCode === room2.roomCode)!;
    expect(room2Entry.events.some((event) => event.label === "Партия началась")).toBe(true);
    expect(room3.profiles.find((p) => p.id === profileId)!.plays).toBe(2);

    // Текущая сессия добавляется ровно один раз к двум архивным.
    const current = room3.characters.find((c) => c.profileId === profileId)!;
    const summary = aggregateProfile(room3.history, profileId, {
      character: current,
      roomCode: room3.roomCode,
    });
    expect(summary.sessions).toBe(3);
    expect(summary.choices.race).toEqual({ Эльф: 1, Человек: 1 });
  });

  it("archives a removed participant and opens their own profile history", () => {
    const deps = makeDeps();
    let state = createInitialState(10);
    state = reduce(state, action.createRoom(), deps);
    const roomCode = state.roomCode;
    const participant = state.characters.find((c) => c.profileId === "p1")!;

    state = reduce(state, action.setClass(participant.id, "Воин"), deps);
    state = reduce(state, action.deleteCharacter(participant.id), deps);

    expect(findChar(state, participant.id)).toBeUndefined();
    expect(state.history.p1).toHaveLength(2);
    const removed = state.history.p1.find(
      (entry) => entry.sessionCharacterId === participant.id,
    )!;
    expect(removed.roomCode).toBe(roomCode);
    expect(removed.classChoices).toMatchObject({ Воин: 1 });
    // Журнал сохраняет автора и время события.
    expect(removed.events.some((event) => event.label.includes("класс"))).toBe(true);
    expect(removed.events.every((event) => event.actor.length > 0)).toBe(true);
    expect(removed.events.every((event) => Number.isFinite(event.time))).toBe(true);

    const opened = reduce(state, action.openProfile("p1"), deps);
    expect(opened.screen).toBe("stats");
    expect(opened.statsTab).toBe("all");
    expect(opened.activeCharacterId).toBe("");
    expect(opened.selectedProfileId).toBe("p1");
    // Сводка строится по профилю p1, а не по чужому персонажу из комнаты.
    expect(aggregateProfile(opened.history, opened.selectedProfileId).sessions).toBe(2);
  });

  it("normalizes a prior v0.3 save with empty history and neutral missing fields", () => {
    const storage = new MemoryStorage();
    const priorV3 = {
      profiles: [{ id: "p1", name: "Гимли", plays: 12, wins: 4 }],
      characters: [legacyCharacter()],
      selectedProfileId: "p1",
      roomCode: "OLD01",
      partyStarted: true,
      events: [],
      activeTurnId: "c1",
      activeCharacterId: "c1",
      role: "admin",
      adminIndex: 0,
      settings: {},
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(priorV3));

    const state = loadInitialState(storage);
    expect(state.history).toEqual({});
    const c = state.characters[0];
    expect(c.race2).toBeNull();
    expect(c.cls2).toBeNull();
    expect(c.escapes).toBe(0);
    expect(c.otherOutcomes).toBe(0);
    // Реальные записанные выборы сохраняются, ничего не синтезируется.
    expect(c.raceChoices).toEqual({ Дварф: 8, Эльф: 2 });
    expect(c.classChoices).toEqual({ Воин: 7 });
    expect(c.comboChoices).toEqual({ "Дварф + Воин": 5 });
  });

  it("ignores removed online/template fields and keeps supported saved settings", () => {
    const storage = new MemoryStorage();
    const priorSave = {
      profiles: [{ id: "p1", name: "Гимли", plays: 12, wins: 4 }],
      characters: [legacyCharacter()],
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
            assists: 2,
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
      events: [
        {
          id: "e2",
          time: 600,
          label: "Партия началась",
          actor: "Администратор",
          entity: "party",
          kind: "party",
        },
      ],
      // Старая схема хранила выбор сети и шаблон вместе с остальными настройками.
      settings: {
        online: true,
        template: "Быстрая партия",
        epic: true,
        winLevel: 18,
        turnTimer: true,
        fightTimer: false,
        turnSeconds: 45,
        fightSeconds: 75,
      },
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(priorSave));

    const state = loadInitialState(storage);

    // Только поддерживаемые ключи, без online/template и без значений шаблона.
    expect(Object.keys(state.settings).sort()).toEqual([
      "epic",
      "fightSeconds",
      "fightTimer",
      "turnSeconds",
      "turnTimer",
      "winLevel",
    ]);
    expect(state.settings).toEqual({
      epic: true,
      winLevel: 18,
      turnTimer: true,
      fightTimer: false,
      turnSeconds: 45,
      fightSeconds: 75,
    });
    expect(state.timerLeft).toBe(45);
    expect(state.profiles).toHaveLength(1);
    expect(state.history.p1[0].events[0].label).toBe("Создана комната");
    expect(state.events[0].label).toBe("Партия началась");
  });

  it("falls back to the v0.2 storage key on the same origin", () => {
    const storage = new MemoryStorage();
    const priorV2 = {
      profiles: [{ id: "p1", name: "Гимли", plays: 12, wins: 4 }],
      characters: [legacyCharacter()],
      selectedProfileId: "p1",
      roomCode: "7F3K9",
      partyStarted: true,
      events: [],
      activeTurnId: "c1",
      activeCharacterId: "c1",
      role: "admin",
      adminIndex: 0,
      settings: {},
    };
    storage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(priorV2));

    const state = loadInitialState(storage);
    expect(state.history).toEqual({});
    expect(state.characters[0].race2).toBeNull();
    expect(state.characters[0].cls2).toBeNull();
    expect(state.characters[0].escapes).toBe(0);
    expect(state.characters[0].otherOutcomes).toBe(0);
    expect(state.characters[0].raceChoices).toEqual({ Дварф: 8, Эльф: 2 });
    expect(state.characters[0].classChoices).toEqual({ Воин: 7 });
  });
});
