// Регрессии жизненного цикла проклятий: независимые подтверждения,
// сохранение после перезагрузки, ручное снятие одноразового флага.
import { describe, expect, it } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import {
  createInitialState,
  loadInitialState,
  makeChar,
  persistState,
  viewerCurseAck,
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

describe("проклятие героя", () => {
  it("требует отдельного подтверждения админа и владельца, другие игроки модалку не видят", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h1").curseNext = true;

    s = reduce(s, action.startBattle("h1"), deps);
    expect(s.battle?.heroId).toBe("h1");
    expect(s.curseAcks).toHaveLength(2);
    expect(s.curseAcks.map((ack) => ack.audience).sort()).toEqual(["admin", "owner"]);
    expect(s.curseAcks.every((ack) => !ack.acknowledged)).toBe(true);

    // Админ подтверждает только своё ожидание.
    const adminAck = viewerCurseAck(s)!;
    expect(adminAck.audience).toBe("admin");
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    expect(viewerCurseAck(s)).toBeUndefined();
    expect(s.curseAcks.find((ack) => ack.audience === "owner")?.acknowledged).toBe(false);

    // Владелец при переключении на свой профиль всё ещё обязан подтвердить.
    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p1"), deps);
    const ownerAck = viewerCurseAck(s);
    expect(ownerAck?.audience).toBe("owner");
    expect(ownerAck?.ownerProfileId).toBe("p1");
    expect(s.modal.kind).toBe("curse-alert");

    // Чужой игрок не получает чужое подтверждение.
    const otherPlayer = reduce(s, action.openProfile("p3"), deps);
    expect(viewerCurseAck(otherPlayer)).toBeUndefined();
    expect(otherPlayer.modal.kind).toBe("none");

    const ownerDone = reduce(s, action.ackCurse(ownerAck!.id), deps);
    s = reduce(ownerDone, action.setRole("admin"), deps);
    expect(viewerCurseAck(s)).toBeUndefined();
  });

  it("подтверждение владельца не закрывает ожидание администратора", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h1").curseAlways = true;
    s = reduce(s, action.startBattle("h1"), deps);

    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p1"), deps);
    const ownerAck = viewerCurseAck(s)!;
    expect(ownerAck.audience).toBe("owner");
    s = reduce(s, action.ackCurse(ownerAck.id), deps);

    s = reduce(s, action.setRole("admin"), deps);
    expect(viewerCurseAck(s)?.audience).toBe("admin");
  });
});

describe("проклятый помощник", () => {
  it("при добавлении помощника создаёт независимые подтверждения админа и владельца", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h2").curseAlways = true;

    s = reduce(s, action.startBattle("h1"), deps);
    expect(s.curseAcks).toHaveLength(0);

    s = reduce(s, action.addHelper("h2"), deps);
    expect(s.curseAcks).toHaveLength(2);
    expect(s.curseAcks.every((ack) => ack.participant === "helper")).toBe(true);
    expect(s.curseAcks.every((ack) => ack.charId === "h2")).toBe(true);

    const adminAck = viewerCurseAck(s)!;
    expect(adminAck.audience).toBe("admin");
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    expect(viewerCurseAck(s)).toBeUndefined();

    // Подтверждение админа не закрывает обязанность владельца помощника.
    s = reduce(s, action.setRole("player"), deps);
    s = reduce(s, action.openProfile("p2"), deps);
    expect(viewerCurseAck(s)?.audience).toBe("owner");

    const wrongView = reduce(s, action.openProfile("p1"), deps);
    expect(viewerCurseAck(wrongView)).toBeUndefined();
  });
});

describe("перезагрузка и просмотр", () => {
  it("сохраняет неподтверждённые ожидания и заново показывает модалку нужному зрителю", () => {
    const deps = makeDeps();
    const mem = new Map<string, string>();
    const storage = {
      getItem: (key: string) => mem.get(key) ?? null,
      setItem: (key: string, value: string) => void mem.set(key, value),
    };

    let s = baseState();
    char(s, "h1").curseAlways = true;
    s = reduce(s, action.startBattle("h1"), deps);
    const adminAck = viewerCurseAck(s)!;
    s = reduce(s, action.ackCurse(adminAck.id), deps);
    persistState(s, storage);

    const loaded = loadInitialState(storage);
    expect(loaded.modal.kind).toBe("none");
    expect(loaded.curseAcks).toHaveLength(2);
    expect(loaded.curseAcks.filter((ack) => !ack.acknowledged)).toHaveLength(1);

    // Админ уже подтвердил, владелец — ещё нет.
    expect(viewerCurseAck(loaded)).toBeUndefined();
    const ownerView = reduce(
      reduce(loaded, action.setRole("player"), deps),
      action.openProfile("p1"),
      deps,
    );
    expect(viewerCurseAck(ownerView)?.audience).toBe("owner");
    expect(ownerView.modal.kind).toBe("curse-alert");

    // Повторная перезагрузка уже с точки зрения владельца возвращает модалку.
    persistState(ownerView, storage);
    const ownerLoaded = loadInitialState(storage);
    expect(ownerLoaded.modal.kind).toBe("curse-alert");
    expect(viewerCurseAck(ownerLoaded)?.audience).toBe("owner");
  });
});

describe("завершение боя", () => {
  it("по явному подтверждению снимает «следующий бой» только у участников, включая помощника", () => {
    const deps = makeDeps();
    let s = baseState();
    Object.assign(char(s, "h1"), { curseNext: true, curseAlways: true });
    Object.assign(char(s, "h2"), { curseNext: true });
    char(s, "h3").curseNext = true;

    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.addHelper("h2"), deps);
    expect(char(s, "h3").curseNext).toBe(true);

    s = reduce(s, action.finishBattle("win", true), deps);
    expect(char(s, "h1").curseNext).toBe(false);
    expect(char(s, "h2").curseNext).toBe(false);
    // Неучастник боя сохраняет собственный флаг.
    expect(char(s, "h3").curseNext).toBe(true);
    // Постоянный флаг не снимается автоматически.
    expect(char(s, "h1").curseAlways).toBe(true);
    // Завершённый бой не оставляет висящих подтверждений.
    expect(s.curseAcks).toHaveLength(0);

    // «Каждый бой» снова требует подтверждения в следующем бою.
    s = reduce(s, action.startBattle("h1"), deps);
    expect(s.curseAcks).toHaveLength(2);
  });

  it("позволяет оставить одноразовый флаг, и он срабатывает в следующем бою", () => {
    const deps = makeDeps();
    let s = baseState();
    char(s, "h1").curseNext = true;

    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("loss", false), deps);
    expect(char(s, "h1").curseNext).toBe(true);

    s = reduce(s, action.startBattle("h1"), deps);
    expect(s.curseAcks).toHaveLength(2);
  });
});

describe("статистика полученных проклятий", () => {
  it("исправление флагов не увеличивает счётчик, ручное событие увеличивает", () => {
    const deps = makeDeps();
    let s = baseState();
    expect(char(s, "h1").cursesGot).toBe(0);

    s = reduce(s, action.toggleCurse("h1", "curseNext"), deps);
    s = reduce(s, action.toggleCurse("h1", "curseAlways"), deps);
    s = reduce(s, action.toggleCurse("h1", "curseNext"), deps);
    expect(char(s, "h1").cursesGot).toBe(0);

    s = reduce(s, action.recordEvent("cursesGot", "h1"), deps);
    expect(char(s, "h1").cursesGot).toBe(1);
    expect(char(s, "h1").cursesThrown).toBe(0);
  });
});
