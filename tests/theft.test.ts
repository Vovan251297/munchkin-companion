// Доменные тесты воровства: определение класса Вора, экшен recordTheft,
// архив истории и разбор LAN-интента.
import { describe, expect, it } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState, isThief, makeChar } from "../src/model/state";
import { parseClientMessage } from "../src/net/protocol";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

function makeParty(cls = "Вор") {
  const deps = makeDeps();
  let s = reduce(createInitialState(1_000), action.createRoom("Гимли"), deps);
  const heroId = s.characters[0].id;
  s = reduce(s, action.startParty(), deps);
  if (cls !== "Без класса") s = reduce(s, action.setClass(heroId, cls), deps);
  return { deps, state: s, heroId };
}

describe("isThief", () => {
  it("распознаёт Вора как основной класс и как второй при Суперманчкине", () => {
    const main = makeChar("c1", "Гимли", "p1");
    main.cls = "Вор";
    expect(isThief(main)).toBe(true);

    const second = makeChar("c2", "Лютик", "p2");
    second.superMunchkin = true;
    second.cls = "Воин";
    second.cls2 = "Вор";
    expect(isThief(second)).toBe(true);

    const disabledSecond = makeChar("c3", "Молния", "p3");
    disabledSecond.superMunchkin = false;
    disabledSecond.cls2 = "Вор";
    expect(isThief(disabledSecond)).toBe(false);

    const other = makeChar("c4", "Бруно", "p4");
    other.cls = "Воин";
    expect(isThief(other)).toBe(false);
  });
});

describe("recordTheft", () => {
  it("записывает удачную и провальную кражу, журнал и закрывает модалку без смены уровня", () => {
    const { deps, state, heroId } = makeParty("Вор");
    const levelBefore = state.characters[0].level;

    let s = reduce(state, action.openModal({ kind: "theft", charId: heroId }), deps);
    expect(s.modal).toEqual({ kind: "theft", charId: heroId });

    s = reduce(s, action.recordTheft(heroId, true), deps);
    expect(s.modal.kind).toBe("none");
    expect(s.characters[0].stolenGood).toBe(1);
    expect(s.characters[0].stolenBad).toBe(0);
    expect(s.characters[0].level).toBe(levelBefore);
    expect(s.events[s.events.length - 1].label).toBe("Гимли: воровство — удачно");
    expect(s.events[s.events.length - 1].kind).toBe("game-event");

    s = reduce(s, action.recordTheft(heroId, false), deps);
    expect(s.characters[0].stolenGood).toBe(1);
    expect(s.characters[0].stolenBad).toBe(1);
    expect(s.characters[0].level).toBe(levelBefore);
    expect(s.events[s.events.length - 1].label).toBe("Гимли: воровство — провал");
  });

  it("отклоняет вора-не-Вора и чужого персонажа, но разрешает игроку своего Вора", () => {
    const { deps, state, heroId } = makeParty("Воин");
    expect(reduce(state, action.recordTheft(heroId, true), deps)).toBe(state);

    const thief = reduce(state, action.setClass(heroId, "Вор"), deps);
    const foreign = {
      ...thief,
      role: "player" as const,
      localPlayerId: "another-player",
    };
    expect(reduce(foreign, action.recordTheft(heroId, true), deps)).toBe(foreign);

    const own = {
      ...thief,
      role: "player" as const,
      localPlayerId: thief.characters[0].profileId,
    };
    const next = reduce(own, action.recordTheft(heroId, true), deps);
    expect(next.characters[0].stolenGood).toBe(1);
  });

  it("сохраняет счётчики краж в history после finishParty", () => {
    const { deps, state, heroId } = makeParty("Вор");
    let s = reduce(state, action.recordTheft(heroId, true), deps);
    s = reduce(s, action.recordTheft(heroId, false), deps);
    s = reduce(s, action.recordTheft(heroId, false), deps);
    const profileId = s.characters[0].profileId;

    s = reduce(s, action.finishParty([heroId]), deps);
    const entry = s.history[profileId]?.[0];
    expect(entry).toBeDefined();
    expect(entry.stolenGood).toBe(1);
    expect(entry.stolenBad).toBe(2);
    expect(entry.events.some((event) => event.label === "Гимли: воровство — удачно")).toBe(true);
    expect(entry.events.some((event) => event.label === "Гимли: воровство — провал")).toBe(true);
  });
});

describe("LAN-интент recordTheft", () => {
  it("валидирует поля интента в парсере", () => {
    const valid = parseClientMessage(
      JSON.stringify({
        v: 1,
        type: "intent",
        playerId: "p1",
        intent: { type: "recordTheft", playerId: "p1", success: true },
      }),
    );
    expect(valid).toEqual({
      v: 1,
      type: "intent",
      playerId: "p1",
      intent: { type: "recordTheft", playerId: "p1", success: true },
    });

    const badSuccess = parseClientMessage(
      JSON.stringify({
        v: 1,
        type: "intent",
        playerId: "p1",
        intent: { type: "recordTheft", playerId: "p1", success: "yes" },
      }),
    );
    expect(badSuccess).toBeNull();

    const badPlayer = parseClientMessage(
      JSON.stringify({
        v: 1,
        type: "intent",
        playerId: "p1",
        intent: { type: "recordTheft", success: false },
      }),
    );
    expect(badPlayer).toBeNull();
  });
});
