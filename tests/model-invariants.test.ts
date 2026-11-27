// Инварианты редьюсера: вторые слоты, права администратора, bestMargin и личный максимум силы.
import { describe, expect, it } from "vitest";
import type { GameState } from "../src/model/types";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState, makeChar } from "../src/model/state";

function makeDeps(random: () => number = () => 0): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random,
    newId: () => `id-${++n}`,
  };
}

/** Партия из двух чистых персонажей: h1 — основной, h2 — возможный помощник. */
function baseState(): GameState {
  const s = createInitialState(1_000);
  s.characters = [makeChar("h1", "Герой", "p1"), makeChar("h2", "Помощник", "p2")];
  s.profiles = [
    { id: "p1", name: "Герой", plays: 0, wins: 0 },
    { id: "p2", name: "Помощник", plays: 0, wins: 0 },
  ];
  s.selectedProfileId = "p1";
  s.adminIndex = 0;
  s.activeTurnId = "h1";
  s.activeCharacterId = "h1";
  s.events = [];
  s.battle = null;
  s.toast = "";
  return s;
}

function hero(s: GameState) {
  return s.characters.find((c) => c.id === "h1")!;
}

function helper(s: GameState) {
  return s.characters.find((c) => c.id === "h2")!;
}

describe("вторые слоты рас и классов", () => {
  it("setRace2 отклоняется, пока Полукровка выключена", () => {
    const s = baseState();
    const next = reduce(s, action.setRace2("h1", "Эльф"), makeDeps());
    expect(next).toBe(s);
    expect(hero(next).race2).toBeNull();
    expect(next.events).toHaveLength(0);
  });

  it("setClass2 отклоняется, пока Суперманчкин выключен", () => {
    const s = baseState();
    const next = reduce(s, action.setClass2("h1", "Вор"), makeDeps());
    expect(next).toBe(s);
    expect(hero(next).cls2).toBeNull();
    expect(next.events).toHaveLength(0);
  });

  it("не принимает значения вне справочного списка", () => {
    const s = baseState();
    hero(s).halfBlood = true;
    hero(s).superMunchkin = true;

    const race = reduce(s, action.setRace2("h1", "Дракон"), makeDeps());
    expect(race).toBe(s);

    const cls = reduce(s, action.setClass2("h1", "Паладин"), makeDeps());
    expect(cls).toBe(s);

    const noClass = reduce(s, action.setClass2("h1", "Без класса"), makeDeps());
    expect(noClass).toBe(s);

    expect(hero(s).race2).toBeNull();
    expect(hero(s).cls2).toBeNull();
    expect(s.events).toHaveLength(0);
  });

  it("отклоняет дубли значений из соседнего слота без события и статистики", () => {
    const s = baseState();
    hero(s).halfBlood = true;
    hero(s).superMunchkin = true;
    hero(s).race2 = "Эльф";
    hero(s).cls = "Воин";

    const race = reduce(s, action.setRace2("h1", "Человек"), makeDeps());
    expect(hero(race).race2).toBe("Эльф");
    expect(hero(race).raceChoices).toEqual({});
    expect(race.events).toHaveLength(0);

    const cls = reduce(s, action.setClass2("h1", "Воин"), makeDeps());
    expect(hero(cls).cls2).toBeNull();
    expect(hero(cls).classChoices).toEqual({});
    expect(cls.events).toHaveLength(0);
  });

  it("одинаковый выбор — no-op без события и статистики", () => {
    const s = baseState();
    hero(s).halfBlood = true;
    hero(s).superMunchkin = true;
    hero(s).race2 = "Эльф";
    hero(s).cls2 = "Вор";

    const race = reduce(s, action.setRace2("h1", "Эльф"), makeDeps());
    expect(race).toBe(s);
    const cls = reduce(s, action.setClass2("h1", "Вор"), makeDeps());
    expect(cls).toBe(s);
    expect(s.events).toHaveLength(0);
  });

  it("разрешает очистить активный второй слот и не трогает пустой", () => {
    const s = baseState();
    hero(s).halfBlood = true;
    hero(s).superMunchkin = true;
    hero(s).race2 = "Эльф";
    hero(s).cls2 = "Вор";

    const cleared = reduce(s, action.setRace2("h1", ""), makeDeps());
    expect(hero(cleared).race2).toBeNull();
    expect(cleared.events).toHaveLength(1);

    const clearedCls = reduce(cleared, action.setClass2("h1", ""), makeDeps());
    expect(hero(clearedCls).cls2).toBeNull();
    expect(clearedCls.events).toHaveLength(2);

    const emptyAgain = reduce(clearedCls, action.setRace2("h1", ""), makeDeps());
    expect(emptyAgain).toBe(clearedCls);
  });

  it("принимает допустимые значения вторых слотов", () => {
    const s = baseState();
    hero(s).halfBlood = true;
    hero(s).superMunchkin = true;

    const race = reduce(s, action.setRace2("h1", "Эльф"), makeDeps());
    expect(hero(race).race2).toBe("Эльф");
    expect(hero(race).raceChoices).toEqual({ Эльф: 1 });

    const cls = reduce(race, action.setClass2("h1", "Вор"), makeDeps());
    expect(hero(cls).cls2).toBe("Вор");
    expect(hero(cls).classChoices).toEqual({ Вор: 1 });
  });

  it("защищает и основные значения перечислений", () => {
    const s = baseState();
    const badRace = reduce(s, action.setRace("h1", "Дракон"), makeDeps());
    expect(badRace).toBe(s);
    const badClass = reduce(s, action.setClass("h1", "Паладин"), makeDeps());
    expect(badClass).toBe(s);

    const race = reduce(s, action.setRace("h1", "Эльф"), makeDeps());
    expect(hero(race).race).toBe("Эльф");
    const cls = reduce(race, action.setClass("h1", "Вор"), makeDeps());
    expect(hero(cls).cls).toBe("Вор");

    const sameClass = reduce(cls, action.setClass("h1", "Вор"), makeDeps());
    expect(sameClass).toBe(cls);
  });
});

describe("права администратора", () => {
  it("игрок не управляет составом партии и таймером", () => {
    const s = baseState();
    s.role = "player";
    s.timerRunning = true;
    s.timerLeft = 10;
    const deps = makeDeps();

    expect(reduce(s, action.addParticipant("Новый"), deps)).toBe(s);
    expect(reduce(s, action.deleteCharacter("h2"), deps)).toBe(s);
    expect(reduce(s, action.nextTurn(), deps)).toBe(s);
    expect(reduce(s, action.nextAdmin(), deps)).toBe(s);
    expect(reduce(s, action.prevAdmin(), deps)).toBe(s);
    expect(reduce(s, action.startParty(), deps)).toBe(s);
    expect(reduce(s, action.toggleTimer(), deps)).toBe(s);
    expect(reduce(s, action.extendTimer(), deps)).toBe(s);
    expect(reduce(s, action.stopTimer(), deps)).toBe(s);
    expect(reduce(s, action.resetTimer("turn"), deps)).toBe(s);
    expect(reduce(s, action.tickTimer(), deps)).toBe(s);
  });

  it("вход в идущую комнату ведёт на экран игрока, до старта — в лобби", () => {
    const s = baseState();
    s.role = "player";
    s.screen = "home";
    s.partyStarted = true;

    const joined = reduce(s, action.joinRoom("p2"), makeDeps());
    expect(joined.role).toBe("player");
    expect(joined.selectedProfileId).toBe("p2");
    expect(joined.screen).toBe("player");

    const pending = baseState();
    pending.role = "player";
    pending.screen = "home";
    pending.partyStarted = false;

    const lobby = reduce(pending, action.joinRoom("p2"), makeDeps());
    expect(lobby.role).toBe("player");
    expect(lobby.selectedProfileId).toBe("p2");
    expect(lobby.screen).toBe("lobby");

    const toggled = reduce(joined, action.setRole("admin"), makeDeps());
    expect(toggled.role).toBe("admin");
  });

  it("администратор добавляет участника", () => {
    const s = baseState();
    const next = reduce(s, action.addParticipant("Новый"), makeDeps());
    expect(next.characters).toHaveLength(3);
    expect(next.profiles.some((p) => p.name === "Новый")).toBe(true);
    expect(next.events).toHaveLength(1);
  });

  it("нельзя удалить последнего участника партии", () => {
    const s = baseState();
    s.characters = [hero(s)];
    s.activeTurnId = "h1";
    s.activeCharacterId = "h1";

    const next = reduce(s, action.deleteCharacter("h1"), makeDeps());
    expect(next.characters).toHaveLength(1);
    expect(next.toast).not.toBe("");
    expect(next.events).toHaveLength(0);
  });

  it("нельзя удалить участника активного боя, но можно постороннего", () => {
    const deps = makeDeps();
    const started = reduce(baseState(), action.startBattle("h1"), deps);
    expect(started.battle?.heroId).toBe("h1");

    const blocked = reduce(started, action.deleteCharacter("h1"), deps);
    expect(blocked.characters).toHaveLength(2);
    expect(blocked.battle).not.toBeNull();
    expect(blocked.events).toHaveLength(1);

    const allowed = reduce(started, action.deleteCharacter("h2"), deps);
    expect(allowed.characters.map((c) => c.id)).toEqual(["h1"]);
    expect(allowed.battle?.heroId).toBe("h1");
    expect(allowed.events).toHaveLength(2);
  });

  it("бросок кубика безопасен при пустой партии", () => {
    const s = baseState();
    s.characters = [];
    const next = reduce(s, action.rollDice(), makeDeps());
    expect(next.diceValue).toBe(1);
    expect(next.events).toHaveLength(1);
    expect(next.events[0].entity).toBe("party");
    expect(next.toast).toContain("1");
  });

  it("в непустой партии бросок привязан к текущему персонажу", () => {
    const s = baseState();
    const next = reduce(s, action.rollDice(), makeDeps(() => 0.99));
    expect(next.diceValue).toBe(6);
    expect(next.events[0].entity).toBe("h1");
  });
});

describe("bestMargin", () => {
  it("первая подтверждённая победа фиксирует даже отрицательный перевес", () => {
    const deps = makeDeps();
    const started = reduce(baseState(), action.startBattle("h1"), deps);
    // Герой 1 уровня против монстра силой 16.
    const finished = reduce(started, action.finishBattle("win"), deps);

    expect(hero(finished).wins).toBe(1);
    expect(hero(finished).bestMargin).toBe(-15);
  });

  it("в следующих победах сохраняется наибольший подписанный перевес", () => {
    const deps = makeDeps();
    let s = reduce(baseState(), action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("win"), deps);
    expect(hero(s).bestMargin).toBe(-15);

    // Бонус +10 → перевес -5, он больше прежнего -15.
    s = reduce(s, action.setBonus("h1", 10), deps);
    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("win"), deps);
    expect(hero(s).bestMargin).toBe(-5);

    // Бонус +20 → перевес +5.
    s = reduce(s, action.setBonus("h1", 20), deps);
    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("win"), deps);
    expect(hero(s).bestMargin).toBe(5);

    // Снова отрицательный перевес не должен затирать лучший результат.
    s = reduce(s, action.setBonus("h1", 0), deps);
    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("win"), deps);
    expect(hero(s).bestMargin).toBe(5);
  });

  it("поражение не меняет bestMargin, а первая победа после него пишется напрямую", () => {
    const deps = makeDeps();
    let s = reduce(baseState(), action.startBattle("h1"), deps);
    s = reduce(s, action.setBonus("h1", 20), deps);
    s = reduce(s, action.finishBattle("loss"), deps);
    expect(hero(s).bestMargin).toBe(0);
    expect(hero(s).wins).toBe(0);

    s = reduce(s, action.setBonus("h1", 0), deps);
    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.finishBattle("win"), deps);
    expect(hero(s).bestMargin).toBe(-15);
  });
});

describe("личный максимум силы", () => {
  it("боевые модификаторы входят в личный максимум, база второго участника — нет", () => {
    const deps = makeDeps();
    const s = baseState();
    Object.assign(hero(s), { level: 5, bonus: 3, maxPower: 8 });
    Object.assign(helper(s), { level: 7, bonus: 9, maxPower: 16 });

    let next = reduce(s, action.startBattle("h1"), deps);
    expect(hero(next).maxPower).toBe(8);
    expect(helper(next).maxPower).toBe(16);

    next = reduce(next, action.addHelper("h2"), deps);
    expect(hero(next).maxPower).toBe(8);
    expect(helper(next).maxPower).toBe(16);

    // Личная сила = уровень + бонус + боевой бонус стороны (5 + 3 + 5).
    next = reduce(next, action.battleMod("heroBonus", 5), deps);
    expect(hero(next).maxPower).toBe(13);
    // Помощник считает свою базу с тем же бонусом стороны: не силу героя.
    expect(helper(next).maxPower).toBe(21);

    // Штраф уменьшает текущую силу, но уже достигнутый максимум сохраняется.
    next = reduce(next, action.battleMod("heroDebuff", 2), deps);
    expect(hero(next).maxPower).toBe(13);
    expect(helper(next).maxPower).toBe(21);

    // Постоянное изменение во время боя тоже считается с модификаторами.
    next = reduce(next, action.setBonus("h1", 6), deps);
    expect(hero(next).maxPower).toBe(14);
    expect(helper(next).maxPower).toBe(21);

    const finished = reduce(next, action.finishBattle("win"), deps);
    expect(hero(finished).maxPower).toBe(14);
    expect(helper(finished).maxPower).toBe(21);
  });

  it("личный рост силы по-прежнему обновляет максимум", () => {
    const s = baseState();
    Object.assign(hero(s), { level: 5, bonus: 3, maxPower: 8 });
    const next = reduce(s, action.setBonus("h1", 7), makeDeps());
    expect(hero(next).maxPower).toBe(12);
  });

  it("отрицательная боевая сила не уменьшает сохранённый максимум", () => {
    const deps = makeDeps();
    let s = baseState();
    Object.assign(hero(s), { level: 1, bonus: 0, maxPower: 1 });
    s = reduce(s, action.startBattle("h1"), deps);
    s = reduce(s, action.battleMod("heroDebuff", 5), deps);
    expect(hero(s).maxPower).toBe(1);
    expect(s.battle?.heroDebuff).toBe(5);
  });
});
