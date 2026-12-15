// Регрессии единого проклятия: ручной флаг, обязательные подтверждения,
// миграция старых сохранений и жёсткие права игрока.
import { describe, expect, it } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import {
  canCurse,
  createInitialState,
  loadInitialState,
  makeChar,
  persistState,
  STORAGE_KEY,
  viewerCurseAck,
  type StorageLike,
} from "../src/model/state";
import type { GameState } from "../src/model/types";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0,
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

function baseState(): GameState {
  const s = createInitialState(1_000);
  s.characters = [
    makeChar("h1", "Герой", "p1"),
    makeChar("h2", "Помощник", "p2"),
    makeChar("h3", "Третий", "p3"),
  ];
  s.profiles = [
    { id: "p1", name: "Герой", plays: 0, wins: 0 },
    { id: "p2", name: "Помощник", plays: 0, wins: 0 },
    { id: "p3", name: "Третий", plays: 0, wins: 0 },
  ];
  s.selectedProfileId = "p1";
  s.role = "admin";
  s.screen = "home";
  s.events = [];
  s.battle = null;
  s.curseAcks = [];
  return s;
}

function char(s: GameState, id: string) {
  return s.characters.find((c) => c.id === id)!;
}

describe("единый флаг проклятия", () => {
  it("админ переключает cursed, пишет событие и не меняет счётчик", () => {
    const deps = makeDeps();
    let s = baseState();
    expect(canCurse(s, "h1")).toBe(true);

    s = reduce(s, action.toggleCurse("h1"), deps);
    expect(char(s, "h1").cursed).toBe(true);
    expect(char(s, "h1").cursesGot).toBe(0);
    expect(s.events[s.events.length - 1]?.label).toBe("Герой: проклятие отмечено");

    s = reduce(s, action.toggleCurse("h1"), deps);
    expect(char(s, "h1").cursed).toBe(false);
    expect(char(s, "h1").cursesGot).toBe(0);
    expect(s.events[s.events.length - 1]?.label).toBe("Герой: проклятие снято");

    s = reduce(s, action.recordEvent("cursesGot", "h1"), deps);
    expect(char(s, "h1").cursesGot).toBe(1);
  });

  it("обычный игрок не может менять cursed, уровень, бонус, бой и таймеры, но может менять свой пол/расу/класс", () => {
    const deps = makeDeps();
    let s = baseState();
    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p1"), deps);
    expect(canCurse(s, "h1")).toBe(false);

    expect(reduce(s, action.toggleCurse("h1"), deps)).toBe(s);
    expect(char(s, "h1").cursed).toBe(false);
    expect(reduce(s, action.setLevel("h1", 5), deps)).toBe(s);
    expect(reduce(s, action.setBonus("h1", 5), deps)).toBe(s);
    const stepped = reduce(s, action.stepLevel("h1", 1), deps);
    expect(char(stepped, "h1").level).toBe(char(s, "h1").level);
    expect(reduce(s, action.startBattle("h1", 16), deps)).toBe(s);
    expect(reduce(s, action.toggleTimer(), deps)).toBe(s);

    s = reduce(s, action.setGender("h1", "Женский"), deps);
    s = reduce(s, action.setRace("h1", "Дварф"), deps);
    s = reduce(s, action.setClass("h1", "Воин"), deps);
    expect(char(s, "h1").gender).toBe("Женский");
    expect(char(s, "h1").race).toBe("Дварф");
    expect(char(s, "h1").cls).toBe("Воин");
  });
});

describe("миграция старых сохранений", () => {
  it("сводит curseNext/curseAlways к cursed и убирает старые поля", () => {
    const variants = [
      { flags: { curseNext: true, curseAlways: false }, expected: true },
      { flags: { curseNext: false, curseAlways: true }, expected: true },
      { flags: { curseNext: false, curseAlways: false }, expected: false },
      { flags: { cursed: true }, expected: true },
    ];

    for (const { flags, expected } of variants) {
      const storage = memoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          profiles: [{ id: "p1", name: "Герой", plays: 0, wins: 0 }],
          characters: [{ ...makeChar("c1", "Герой", "p1"), ...flags }],
        }),
      });
      const loaded = loadInitialState(storage);
      const migrated = loaded.characters[0];
      expect(migrated.cursed).toBe(expected);
      expect(migrated).not.toHaveProperty("curseNext");
      expect(migrated).not.toHaveProperty("curseAlways");
    }
  });
});

describe("обязательное подтверждение в бою", () => {
  it("старт боя с проклятым героем требует подтверждения админа и владельца", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h1").cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.modal.kind).toBe("curse-alert");
    expect(s.curseAcks).toHaveLength(2);
    expect(s.curseAcks.map((ack) => ack.audience).sort()).toEqual(["admin", "owner"]);
    expect(s.curseAcks.every((ack) => !ack.acknowledged)).toBe(true);

    const adminAck = viewerCurseAck(s)!;
    expect(adminAck.audience).toBe("admin");
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    expect(viewerCurseAck(s)).toBeUndefined();
    expect(s.curseAcks.find((ack) => ack.audience === "owner")?.acknowledged).toBe(false);

    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p1"), deps);
    const ownerAck = viewerCurseAck(s);
    expect(ownerAck?.audience).toBe("owner");
    expect(ownerAck?.ownerProfileId).toBe("p1");
    expect(s.modal.kind).toBe("curse-alert");

    const otherPlayer = reduce(s, action.openProfile("p3"), deps);
    expect(viewerCurseAck(otherPlayer)).toBeUndefined();
    expect(otherPlayer.modal.kind).toBe("none");

    s = reduce(s, action.ackCurse(ownerAck!.id), deps);
    s = reduce(s, action.setRole("admin"), deps);
    expect(viewerCurseAck(s)).toBeUndefined();
  });

  it("добавление проклятого помощника тоже поднимает curse-alert", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h2").cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.curseAcks).toHaveLength(0);

    s = reduce(s, action.addHelper("h2"), deps);
    expect(s.modal.kind).toBe("curse-alert");
    expect(s.curseAcks).toHaveLength(2);
    expect(s.curseAcks.every((ack) => ack.participant === "helper")).toBe(true);
    expect(s.curseAcks.every((ack) => ack.charId === "h2")).toBe(true);

    const adminAck = viewerCurseAck(s)!;
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p2"), deps);
    expect(viewerCurseAck(s)?.audience).toBe("owner");

    const wrongView = reduce(s, action.openProfile("p1"), deps);
    expect(viewerCurseAck(wrongView)).toBeUndefined();
  });

  it("сохраняет неподтверждённое ожидание после перезагрузки", () => {
    const deps = makeDeps();
    const storage = memoryStorage();
    let s = baseState();
    char(s, "h1").cursed = true;
    s = reduce(s, action.startBattle("h1", 16), deps);
    const adminAck = viewerCurseAck(s)!;
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    persistState(s, storage);

    const loaded = loadInitialState(storage);
    expect(loaded.modal.kind).toBe("none");
    expect(loaded.curseAcks).toHaveLength(2);
    expect(loaded.curseAcks.filter((ack) => !ack.acknowledged)).toHaveLength(1);
    expect(viewerCurseAck(loaded)).toBeUndefined();

    const ownerView = reduce(
      reduce(loaded, action.setRole("player"), deps),
      action.openProfile("p1"),
      deps,
    );
    expect(viewerCurseAck(ownerView)?.audience).toBe("owner");
    expect(ownerView.modal.kind).toBe("curse-alert");

    const ownerLoaded = (() => {
      const nextStorage = memoryStorage();
      persistState(ownerView, nextStorage);
      return loadInitialState(nextStorage);
    })();
    expect(ownerLoaded.modal.kind).toBe("curse-alert");
    expect(viewerCurseAck(ownerLoaded)?.audience).toBe("owner");
  });
});

describe("завершение боя", () => {
  it("очищает подтверждения, сохраняет cursed и снова предупреждает в следующем бою", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h1").cursed = true;
    char(s, "h2").cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    s = reduce(s, action.addHelper("h2"), deps);
    expect(s.curseAcks).toHaveLength(4);

    s = reduce(s, action.finishBattle("win"), deps);
    expect(s.curseAcks).toHaveLength(0);
    expect(s.modal.kind).toBe("none");
    expect(char(s, "h1").cursed).toBe(true);
    expect(char(s, "h2").cursed).toBe(true);

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.curseAcks).toHaveLength(2);
    expect(s.modal.kind).toBe("curse-alert");
  });

  it("убирает cursed только ручным действием администратора", () => {
    const deps = makeDeps();
    let s = baseState();
    s = reduce(s, action.toggleCurse("h1"), deps);
    s = reduce(s, action.startBattle("h1", 16), deps);
    s = reduce(s, action.finishBattle("loss"), deps);
    expect(char(s, "h1").cursed).toBe(true);

    s = reduce(s, action.toggleCurse("h1"), deps);
    expect(char(s, "h1").cursed).toBe(false);
    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.curseAcks).toHaveLength(0);
    expect(s.modal.kind).toBe("none");
  });
});

describe("проклятие хоста-участника v0.4", () => {
  it("проклятый хост начинает бой и закрывает alert одним подтверждением", () => {
    const deps = makeDeps();
    let s = baseState();
    const host = char(s, "h1");
    host.profileId = s.localPlayerId;
    s.selectedProfileId = s.localPlayerId;
    host.cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.modal.kind).toBe("curse-alert");
    expect(s.curseAcks).toHaveLength(1);
    expect(s.curseAcks[0]).toMatchObject({
      audience: "admin",
      ownerProfileId: s.localPlayerId,
      acknowledged: false,
    });

    s = reduce(s, action.ackCurse(viewerCurseAck(s)!.id), deps);
    expect(s.modal.kind).toBe("none");
    expect(s.curseAcks).toEqual([]);
  });

  it("проклятый хост-помощник закрывает alert одним подтверждением", () => {
    const deps = makeDeps();
    let s = baseState();
    const host = char(s, "h2");
    host.profileId = s.localPlayerId;
    host.cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.curseAcks).toEqual([]);
    expect(s.modal.kind).toBe("none");

    s = reduce(s, action.addHelper("h2"), deps);
    expect(s.modal.kind).toBe("curse-alert");
    expect(s.curseAcks).toHaveLength(1);
    expect(s.curseAcks[0]).toMatchObject({
      audience: "admin",
      participant: "helper",
      ownerProfileId: s.localPlayerId,
    });

    s = reduce(s, action.ackCurse(viewerCurseAck(s)!.id), deps);
    expect(s.modal.kind).toBe("none");
    expect(s.curseAcks).toEqual([]);
  });

  it("обычный проклятый игрок по-прежнему требует двух подтверждений и сохраняет cursed", () => {
    const deps = makeDeps();
    let s = baseState();
    expect(char(s, "h2").profileId).not.toBe(s.localPlayerId);
    char(s, "h2").cursed = true;
    const level = char(s, "h2").level;
    const bonus = char(s, "h2").bonus;

    s = reduce(s, action.startBattle("h2", 16), deps);
    expect(s.curseAcks).toHaveLength(2);
    const adminAck = viewerCurseAck(s)!;
    expect(adminAck.audience).toBe("admin");

    s = reduce(s, action.ackCurse(adminAck.id), deps);
    expect(s.curseAcks.filter((ack) => !ack.acknowledged)).toHaveLength(1);
    expect(s.curseAcks.find((ack) => ack.audience === "owner")?.acknowledged).toBe(false);

    s = reduce(s, action.finishBattle("win"), deps);
    expect(char(s, "h2").cursed).toBe(true);
    expect(char(s, "h2").level).toBe(level);
    expect(char(s, "h2").bonus).toBe(bonus);
    expect(s.curseAcks).toEqual([]);
  });

  it("подтверждение хоста за себя переходит к предупреждению о проклятом помощнике", () => {
    const deps = makeDeps();
    let s = baseState();
    const host = char(s, "h1");
    host.profileId = s.localPlayerId;
    s.selectedProfileId = s.localPlayerId;
    host.cursed = true;
    char(s, "h2").cursed = true;

    s = reduce(s, action.startBattle("h1", 16), deps);
    expect(s.curseAcks).toHaveLength(1);
    s = reduce(s, action.addHelper("h2"), deps);
    expect(s.curseAcks).toHaveLength(3);

    const hostAck = viewerCurseAck(s)!;
    expect(hostAck.charId).toBe("h1");
    s = reduce(s, action.ackCurse(hostAck.id), deps);
    expect(s.curseAcks).toHaveLength(2);
    expect(s.modal).toMatchObject({
      kind: "curse-alert",
      text: expect.stringContaining("Помощник"),
    });

    const helperAck = viewerCurseAck(s)!;
    expect(helperAck.charId).toBe("h2");
    s = reduce(s, action.ackCurse(helperAck.id), deps);
    expect(s.modal.kind).toBe("none");
    expect(s.curseAcks.map((ack) => ack.charId)).toEqual(["h2", "h2"]);
    expect(s.curseAcks.filter((ack) => !ack.acknowledged)).toHaveLength(1);
  });

  it("createRoom с localPlayerId без profiles[] корректно стартует партию", () => {
    const deps = makeDeps();
    const initial = createInitialState(1_000);
    const localId = initial.localPlayerId;
    expect(initial.profiles.some((p) => p.id === localId)).toBe(false);

    const lobby = reduce(initial, action.createRoom("Гимли"), deps);
    expect(lobby.characters).toHaveLength(1);
    expect(lobby.characters[0].profileId).toBe(localId);
    expect(lobby.partyStarted).toBe(false);

    const started = reduce(lobby, action.startParty(), deps);
    expect(started.partyStarted).toBe(true);
    expect(started.role).toBe("admin");
    expect(started.screen).toBe("admin");
    expect(started.events.some((event) => event.label === "Партия началась")).toBe(true);
    expect(started.profiles.some((p) => p.id === localId)).toBe(false);
  });
});
