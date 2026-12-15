// Старт боя v0.5: запрос силы первого монстра вместо дефолтного монстра 16,
// двухшаговый поток с проклятием и стабильный id боя.
import { describe, expect, it } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState, makeChar } from "../src/model/state";
import type { Action, GameState } from "../src/model/types";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

const deps = makeDeps();

function baseState(): GameState {
  const s = createInitialState(1_000);
  s.characters = [makeChar("h1", "Герой", "p1"), makeChar("h2", "Второй", "p2")];
  s.profiles = [
    { id: "p1", name: "Герой", plays: 0, wins: 0 },
    { id: "p2", name: "Второй", plays: 0, wins: 0 },
  ];
  s.selectedProfileId = "p1";
  s.role = "admin";
  s.screen = "admin";
  s.events = [];
  return s;
}

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((s, a) => reduce(s, a, deps), state);
}

describe("старт боя: запрос первого монстра", () => {
  it("без проклятия открывает запрос первого монстра и не создаёт бой", () => {
    const s = run(baseState(), action.startBattle("h1"));
    expect(s.battle).toBeNull();
    expect(s.modal).toEqual({ kind: "first-monster", charId: "h1" });
  });

  it("отмена запроса не создаёт бой", () => {
    const s = run(baseState(), action.startBattle("h1"), action.closeModal());
    expect(s.battle).toBeNull();
    expect(s.modal.kind).toBe("none");
  });

  it("создаёт бой ровно с указанным монстром, а не с дефолтным 16", () => {
    const s = run(baseState(), action.startBattle("h1"), action.startBattle("h1", 7));
    expect(s.battle).not.toBeNull();
    expect(s.battle!.id).toBeTruthy();
    expect(s.battle!.monsters).toHaveLength(1);
    expect(s.battle!.monsters[0].power).toBe(7);
    expect(s.screen).toBe("battle");
    expect(s.modal.kind).toBe("none");
  });

  it("отклоняет силу меньше 1 и оставляет запрос открытым", () => {
    const s = run(baseState(), action.startBattle("h1"), action.startBattle("h1", 0));
    expect(s.battle).toBeNull();
    expect(s.modal.kind).toBe("first-monster");
    expect(s.toast).toContain("от 1");
  });

  it("у каждого нового боя свой id", () => {
    let s = run(baseState(), action.startBattle("h1", 5));
    const firstId = s.battle!.id;
    s = run(s, action.finishBattle("win"));
    s = run(s, action.startBattle("h2", 5));
    expect(s.battle!.id).not.toBe(firstId);
  });
});

describe("старт боя: проклятие до первого монстра", () => {
  it("с проклятым героем сначала curse-alert, после подтверждения — первый монстр", () => {
    let s = baseState();
    s.characters[0].cursed = true;

    s = run(s, action.startBattle("h1"));
    expect(s.battle).toBeNull();
    expect(s.modal).toMatchObject({ kind: "curse-alert", charId: "h1" });

    s = run(s, action.openModal({ kind: "first-monster", charId: "h1", curseConfirmed: true }));
    expect(s.modal).toMatchObject({ kind: "first-monster", charId: "h1" });

    s = run(s, action.startBattle("h1", 9));
    expect(s.battle!.monsters[0].power).toBe(9);
    // Хост уже подтвердил проклятие: повторного alert ему не показываем...
    expect(s.modal.kind).toBe("none");
    // ...но владелец героя по-прежнему получает своё подтверждение.
    expect(s.curseAcks.map((ack) => ack.audience)).toEqual(["owner"]);
  });

  it("хосту, который сам играет проклятым героем, не показывается повторный alert", () => {
    let s = baseState();
    s.characters[0].profileId = s.localPlayerId;
    s.characters[0].cursed = true;

    s = run(s, action.startBattle("h1"));
    expect(s.modal).toMatchObject({ kind: "curse-alert", charId: "h1" });

    s = run(s, action.openModal({ kind: "first-monster", charId: "h1", curseConfirmed: true }));
    s = run(s, action.startBattle("h1", 9));

    expect(s.battle).not.toBeNull();
    expect(s.curseAcks).toEqual([]);
    expect(s.modal.kind).toBe("none");
  });

  it("владельцу проклятого героя после старта достаётся owner-подтверждение", () => {
    let s = baseState();
    s.characters[1].cursed = true;

    s = run(s, action.startBattle("h2"));
    expect(s.modal.kind).toBe("curse-alert");

    s = run(s, action.openModal({ kind: "first-monster", charId: "h2", curseConfirmed: true }));
    s = run(s, action.startBattle("h2", 5));

    expect(s.battle).not.toBeNull();
    expect(s.curseAcks.map((ack) => ack.audience)).toEqual(["owner"]);
    expect(s.modal.kind).toBe("none");
  });
});
