// Доменные тесты: чистая логика состояния, переключатели, бой, права, статистика.
// Не зависят от DOM и UI-примитивов.
import { describe, it, expect } from "vitest";
import { reduce, action, type ReducerDeps } from "../src/model/reducer";
import {
  createInitialState,
  loadInitialState,
  persistState,
  describeDelta,
  visibleSlots,
  comboKey,
  formatTimer,
  mostCommon,
  canEditIdentity,
  battleDelta,
  heroTotal,
  monsterTotal,
} from "../src/model/state";
import { createDemoState } from "./fixtures";
import type { Action, GameState } from "../src/model/types";

let counter = 0;
const deps: ReducerDeps = {
  now: () => 1_000_000,
  random: () => 0.5, // d6 → 4
  newId: () => `id${++counter}`,
};

function fresh(): GameState {
  return createDemoState(1_000_000);
}

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((s, a) => reduce(s, a, deps), state);
}

describe("стартовое состояние и навигация", () => {
  it("первый запуск без localStorage даёт чистое состояние без демо-партии", () => {
    const storage = {
      data: new Map<string, string>(),
      getItem(key: string) {
        return this.data.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        this.data.set(key, value);
      },
    };
    const s = loadInitialState(storage);
    const freshInitial = createInitialState();
    for (const state of [s, freshInitial]) {
      expect(state.screen).toBe("home");
      expect(state.partyStarted).toBe(false);
      expect(state.roomCode).toBe("");
      expect(state.characters).toEqual([]);
      expect(state.profiles).toEqual([]);
      expect(state.history).toEqual({});
      expect(state.events).toEqual([]);
      expect(state.lastUsedName).toBe("");
      expect(state.selectedProfileId).toBe("");
      expect(state.activeCharacterId).toBe("");
      expect(state.localPlayerId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    }
  });

  it("сохранённая активная партия загружается из localStorage без потери данных", () => {
    const storage = {
      data: new Map<string, string>(),
      getItem(key: string) {
        return this.data.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        this.data.set(key, value);
      },
    };
    const saved = createDemoState(1_000_000);
    saved.roomCode = "ROOM9";
    saved.lastUsedName = "Тест";
    saved.localPlayerId = "11111111-1111-4111-8111-111111111111";
    persistState(saved, storage);

    const loaded = loadInitialState(storage);
    expect(loaded.partyStarted).toBe(true);
    expect(loaded.roomCode).toBe("ROOM9");
    expect(loaded.lastUsedName).toBe("Тест");
    expect(loaded.localPlayerId).toBe("11111111-1111-4111-8111-111111111111");
    expect(loaded.characters).toHaveLength(4);
    expect(loaded.profiles).toHaveLength(4);
    expect(loaded.events.length).toBeGreaterThan(0);
  });

  it("демо-фикстура содержит персонажей и профили", () => {
    const s = fresh();
    expect(s.profiles.length).toBe(4);
    expect(s.characters.length).toBe(4);
    expect(s.characters[0].level).toBeGreaterThan(1);
  });

  it("go переключает экран и сбрасывает модалку", () => {
    const s = run(fresh(), action.go("battle"));
    expect(s.screen).toBe("battle");
    expect(s.modal.kind).toBe("none");
  });

  it("createRoom сбрасывает игровое состояние, но не профили", () => {
    const before = fresh();
    const profilesCount = before.profiles.length;
    const s = run(before, action.createRoom());
    expect(s.characters[0].level).toBe(1);
    expect(s.characters[0].bonus).toBe(0);
    expect(s.characters[0].cls).toBe("Без класса");
    expect(s.characters[0].race).toBe("Человек");
    expect(s.characters[0].halfBlood).toBe(false);
    expect(s.characters[0].superMunchkin).toBe(false);
    expect(s.battle).toBeNull();
    expect(s.profiles.length).toBe(profilesCount);
  });
});

describe("условные слоты класса и расы", () => {
  it("Суперманчкин раскрывает второй слот класса", () => {
    const s = run(fresh(), action.toggleSuperMunchkin("c1"));
    expect(s.characters.find((c) => c.id === "c1")?.superMunchkin).toBe(true);
    expect(visibleSlots(s.characters.find((c) => c.id === "c1")!)).toEqual({ raceSlots: 1, classSlots: 2 });
  });

  it("Полукровка раскрывает второй слот расы", () => {
    const s = run(fresh(), action.toggleHalfBlood("c1"));
    expect(visibleSlots(s.characters.find((c) => c.id === "c1")!)).toEqual({ raceSlots: 2, classSlots: 1 });
  });

  it("второй слот появляется пустым, без автовыбора", () => {
    const s = run(fresh(), action.toggleSuperMunchkin("c1"), action.toggleHalfBlood("c1"));
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.cls2).toBeNull();
    expect(c.race2).toBeNull();
  });

  it("отключение Суперманчкина очищает второй класс", () => {
    const s = run(
      fresh(),
      action.toggleSuperMunchkin("c1"),
      action.setClass2("c1", "Вор"),
      action.toggleSuperMunchkin("c1"),
    );
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.superMunchkin).toBe(false);
    expect(c.cls2).toBeNull();
  });

  it("отключение Полукровки очищает вторую расу", () => {
    const s = run(
      fresh(),
      action.toggleHalfBlood("c1"),
      action.setRace2("c1", "Эльф"),
      action.toggleHalfBlood("c1"),
    );
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.halfBlood).toBe(false);
    expect(c.race2).toBeNull();
  });

  it("не допускает двух одинаковых классов", () => {
    const s = run(
      fresh(),
      action.toggleSuperMunchkin("c1"),
      action.setClass("c1", "Воин"),
      action.setClass2("c1", "Воин"),
    );
    expect(s.characters.find((c) => c.id === "c1")?.cls2).toBeNull();
  });

  it("не допускает двух одинаковых рас", () => {
    const s = run(
      fresh(),
      action.toggleHalfBlood("c1"),
      action.setRace("c1", "Дварф"),
      action.setRace2("c1", "Дварф"),
    );
    expect(s.characters.find((c) => c.id === "c1")?.race2).toBeNull();
  });
});

describe("уровень и бонус", () => {
  it("администратор меняет уровень и бонус с карточки", () => {
    const s = run(fresh(), action.setLevel("c1", 9), action.setBonus("c1", -2));
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.level).toBe(9);
    expect(c.bonus).toBe(-2);
  });

  it("уровень не опускается ниже 1", () => {
    const s = run(fresh(), action.setLevel("c1", 0));
    expect(s.characters.find((c) => c.id === "c1")?.level).toBe(1);
  });

  it("игрок не может менять уровень", () => {
    const s = run(fresh(), action.setRole("player"), action.setLevel("c2", 20));
    expect(s.characters.find((c) => c.id === "c2")?.level).toBe(6); // Лютик, исходный уровень
  });
});

describe("бой", () => {
  it("создаёт бой с одним монстром", () => {
    const s = run(fresh(), action.startBattle("c1", 16));
    expect(s.battle).not.toBeNull();
    expect(s.battle!.heroId).toBe("c1");
    expect(s.battle!.monsters.length).toBe(1);
    expect(s.screen).toBe("battle");
  });

  it("на комнату только один бой", () => {
    const s = run(fresh(), action.startBattle("c1", 16), action.startBattle("c2"));
    expect(s.battle!.heroId).toBe("c1");
  });

  it("добавляет помощника и нескольких монстров", () => {
    const s = run(
      fresh(),
      action.startBattle("c1", 16),
      action.addHelper("c2"),
      action.addMonster(10),
      action.addMonster(5),
    );
    expect(s.battle!.helperId).toBe("c2");
    expect(s.battle!.monsters.length).toBe(3);
  });

  it("боевые бонус и штраф независимы для сторон", () => {
    const s = run(
      fresh(),
      action.startBattle("c1", 16),
      action.battleMod("heroBonus", 3),
      action.battleMod("heroDebuff", 2),
      action.battleMod("monsterBonus", 1),
      action.battleMod("monsterDebuff", 4),
    );
    expect(s.battle!.heroBonus).toBe(3);
    expect(s.battle!.heroDebuff).toBe(2);
    expect(s.battle!.monsterBonus).toBe(1);
    expect(s.battle!.monsterDebuff).toBe(4);
  });

  it("старт боя не засчитывает исход, а равная разница сил нейтральна", () => {
    const before = fresh();
    const beforeHero = before.characters.find((c) => c.id === "c1")!;
    const s = run(before, action.startBattle("c1", 16));
    const hero = s.characters.find((c) => c.id === "c1")!;

    // Демо-персонаж уже имеет историю: старт боя не должен её менять.
    expect(hero.fights).toBe(beforeHero.fights);
    expect(hero.wins).toBe(beforeHero.wins);
    expect(describeDelta(10, 10)).toEqual({ value: "0", side: "Силы равны" });

    const delta = battleDelta(s, s.battle!);
    const d = describeDelta(heroTotal(s, s.battle!), monsterTotal(s.battle!));
    expect(d.value).toBe(delta >= 0 ? `+${delta}` : `−${Math.abs(delta)}`);
    expect(d.side).not.toMatch(/побед/i);
  });

  it("завершение боя фиксирует исход вручную и не меняет уровень", () => {
    const before = fresh();
    const beforeHero = before.characters.find((c) => c.id === "c1")!;
    const s = run(before, action.startBattle("c1", 16), action.finishBattle("win"));
    const c = s.characters.find((c) => c.id === "c1")!;

    expect(s.battle).toBeNull();
    expect(c.wins).toBe(beforeHero.wins + 1);
    expect(c.fights).toBe(beforeHero.fights + 1);
    expect(c.level).toBe(beforeHero.level); // без автоповышения уровня
  });

  it("помощник учитывается как участник боя для блокировки редактирования", () => {
    // Админ начинает бой Гимли и добавляет Лютика помощником, затем роли меняются.
    const s = run(
      fresh(),
      action.startBattle("c1", 16),
      action.addHelper("c2"),
      action.setRole("player"),
      action.openProfile("p2"),
    );
    expect(canEditIdentity(s, "c2")).toBe(false); // помощник заблокирован
  });

  it("администратор может редактировать помощника в бою", () => {
    const s = run(fresh(), action.startBattle("c1", 16), action.addHelper("c2"));
    expect(canEditIdentity(s, "c2")).toBe(true);
  });
});

describe("проклятия", () => {
  it("старт боя с проклятым героем показывает блокирующее уведомление", () => {
    const s = run(fresh(), action.toggleCurse("c1"), action.startBattle("c1", 16));
    expect(s.modal.kind).toBe("curse-alert");
  });

  it("присоединение проклятого помощника показывает уведомление", () => {
    const s = run(fresh(), action.startBattle("c1", 16), action.toggleCurse("c2"), action.addHelper("c2"));
    expect(s.modal.kind).toBe("curse-alert");
  });

  it("флаг снимается только вручную", () => {
    const s = run(fresh(), action.toggleCurse("c1"), action.toggleCurse("c1"));
    expect(s.characters.find((c) => c.id === "c1")?.cursed).toBe(false);
  });
});

describe("раса Гном", () => {
  it("выбирается основной и второй расой, но не дублируется", () => {
    let s = run(fresh(), action.setRace("c1", "Гном"));
    expect(s.characters.find((c) => c.id === "c1")?.race).toBe("Гном");

    s = run(s, action.toggleHalfBlood("c1"));
    s = run(s, action.setRace2("c1", "Гном"));
    expect(s.characters.find((c) => c.id === "c1")?.race2).toBeNull();
    expect(s.toast).toBe("Расы не должны повторяться");

    s = run(s, action.setRace2("c1", "Эльф"));
    expect(s.characters.find((c) => c.id === "c1")?.race2).toBe("Эльф");

    s = run(s, action.setRace("c1", "Эльф"));
    expect(s.characters.find((c) => c.id === "c1")?.race).toBe("Гном");
    expect(s.toast).toBe("Расы не должны повторяться");
  });
});

describe("статистика осознанных выборов", () => {
  it("смена класса увеличивает счётчик выбора класса", () => {
    const s = run(fresh(), action.setClass("c3", "Воин"));
    expect(s.characters.find((c) => c.id === "c3")?.classChoices["Воин"]).toBe(1);
  });

  it("повторный выбор того же значения не создаёт событие", () => {
    const s = run(fresh(), action.setClass("c1", "Воин"));
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.classChoices["Воин"]).toBe(7); // не изменилось после no-op
  });

  it("«Без класса» не считается выбором класса", () => {
    const s = run(fresh(), action.setClass("c1", "Без класса"));
    expect(s.characters.find((c) => c.id === "c1")?.classChoices["Без класса"]).toBeUndefined();
  });

  it("комбинация не зависит от порядка классов", () => {
    const base = fresh().characters[0];
    const a = { ...base, superMunchkin: true, cls: "Воин", cls2: "Вор", race: "Дварф", race2: null, halfBlood: false };
    const b = { ...base, superMunchkin: true, cls: "Вор", cls2: "Воин", race: "Дварф", race2: null, halfBlood: false };
    expect(comboKey(a)).toBe(comboKey(b));
  });

  it("mostCommon выводит лидера по количеству выборов", () => {
    expect(mostCommon({ Дварф: 8, Эльф: 2 })).toContain("Дварф");
  });

  it("включённые флаги без второго значения дают отдельную комбинацию", () => {
    const plain = fresh().characters.find((c) => c.id === "c3")!;
    const plainKey = comboKey(plain);

    const half = run(fresh(), action.toggleHalfBlood("c3"));
    const halfChar = half.characters.find((c) => c.id === "c3")!;
    expect(comboKey(halfChar)).not.toBe(plainKey);
    expect(halfChar.comboChoices[plainKey]).toBeUndefined();
    expect(halfChar.comboChoices[comboKey(halfChar)]).toBe(1);

    const both = run(half, action.toggleSuperMunchkin("c3"));
    const bothChar = both.characters.find((c) => c.id === "c3")!;
    expect(comboKey(bothChar)).not.toBe(comboKey(halfChar));
    expect(bothChar.comboChoices[comboKey(bothChar)]).toBe(1);
    expect(bothChar.comboChoices[comboKey(halfChar)]).toBe(1);
  });

  it("выбор, очистка и выключение второго слота считаются по одному разу", () => {
    let s = run(fresh(), action.toggleHalfBlood("c3"), action.toggleSuperMunchkin("c3"));
    const c3 = () => s.characters.find((c) => c.id === "c3")!;
    const emptyConfig = comboKey(c3());

    s = run(s, action.setRace2("c3", "Дварф"), action.setClass2("c3", "Вор"));
    const configured = comboKey(c3());
    expect(configured).not.toBe(emptyConfig);
    expect(c3().comboChoices[configured]).toBe(1);

    s = run(s, action.setRace2("c3", ""));
    const raceCleared = comboKey(c3());
    expect(raceCleared).not.toBe(configured);
    expect(c3().comboChoices[raceCleared]).toBe(1);

    s = run(s, action.setClass2("c3", ""));
    expect(comboKey(c3())).toBe(emptyConfig);
    expect(c3().comboChoices[emptyConfig]).toBe(2);

    s = run(s, action.toggleHalfBlood("c3"));
    const halfOff = comboKey(c3());
    expect(halfOff).not.toBe(emptyConfig);
    expect(c3().comboChoices[halfOff]).toBe(1);
  });
});

describe("таймеры, кубик и прочее", () => {
  it("таймер принимает минимум 10 секунд и тикает до нуля только после старта", () => {
    const paused = run(fresh(), action.setTimerSeconds("turn", 3), action.resetTimer("turn"));
    expect(paused.settings.turnSeconds).toBe(10);
    expect(paused.timerLeft).toBe(10);
    expect(run(paused, action.tickTimer()).timerLeft).toBe(10); // без старта не тикает

    let s = run(paused, action.toggleTimer());
    expect(s.timerRunning).toBe(true);
    for (let i = 0; i < 9; i += 1) s = run(s, action.tickTimer());
    expect(s.timerLeft).toBe(1);
    expect(s.timerRunning).toBe(true);

    s = run(s, action.tickTimer());
    expect(s.timerLeft).toBe(0);
    expect(s.timerRunning).toBe(false);
    expect(run(s, action.tickTimer()).timerLeft).toBe(0);
  });

  it("настройки таймеров хода и боя независимы", () => {
    const s = run(
      fresh(),
      action.setTimerSeconds("turn", 30),
      action.setTimerSeconds("fight", 45),
      action.toggleTimerSetting("turn"),
    );
    expect(s.settings.turnSeconds).toBe(30);
    expect(s.settings.fightSeconds).toBe(45);
    expect(s.settings.turnTimer).toBe(true);
    expect(s.settings.fightTimer).toBe(false);

    const both = run(s, action.toggleTimerSetting("fight"));
    expect(both.settings.fightTimer).toBe(true);
    expect(run(both, action.resetTimer("fight")).timerLeft).toBe(45);

    const turn = run(both, action.resetTimer("turn"));
    expect(turn.timerLeft).toBe(30);
    expect(turn.timerRunning).toBe(false);
  });

  it("продлевает таймер на 30 секунд и завершает его без исхода боя", () => {
    const before = fresh();
    const beforeHero = before.characters.find((c) => c.id === "c1")!;
    let s = run(
      before,
      action.startBattle("c1", 16),
      action.setTimerSeconds("fight", 20),
      action.resetTimer("fight"),
      action.toggleTimer(),
    );
    expect(s.timerLeft).toBe(20);
    expect(s.timerRunning).toBe(true);

    const eventsBefore = s.events.length;
    s = run(s, action.extendTimer());
    expect(s.timerLeft).toBe(50);
    expect(s.timerRunning).toBe(true);
    expect(s.events).toHaveLength(eventsBefore + 1);
    expect(s.events.at(-1)?.kind).toBe("timer");

    s = run(s, action.stopTimer());
    expect(s.timerLeft).toBe(0);
    expect(s.timerRunning).toBe(false);
    expect(s.events.at(-1)?.label).toContain("завершён");
    // Остановка таймера не завершает бой и не подменяет ручной исход.
    expect(s.battle).not.toBeNull();
    expect(s.screen).toBe("battle");
    expect(s.characters.find((c) => c.id === "c1")!.fights).toBe(beforeHero.fights);
  });

  it("d6 даёт значение от 1 до 6", () => {
    const s = run(fresh(), action.rollDice());
    expect(s.diceValue).toBe(4);
    expect(s.diceValue).toBeGreaterThanOrEqual(1);
    expect(s.diceValue).toBeLessThanOrEqual(6);
  });

  it("formatTimer форматирует минуты и секунды", () => {
    expect(formatTimer(90)).toBe("01:30");
    expect(formatTimer(5)).toBe("00:05");
  });

  it("удаление персонажа не удаляет профиль", () => {
    const before = fresh();
    const s = run(before, action.deleteCharacter("c2"));
    expect(s.characters.find((c) => c.id === "c2")).toBeUndefined();
    expect(s.profiles.find((p) => p.id === "p2")).toBeDefined();
  });

  it("сброс персонажа сохраняет статистику и историю выбора", () => {
    const s = run(fresh(), action.resetCharacter("c1"));
    const c = s.characters.find((c) => c.id === "c1")!;
    expect(c.level).toBe(1);
    expect(c.cls).toBe("Без класса");
    expect(c.fights).toBe(12);
    expect(c.raceChoices["Дварф"]).toBe(8);
  });

  it("создание профиля и участника добавляет записи", () => {
    const s = run(fresh(), action.createProfile("Новый"), action.addParticipant("Гость"));
    expect(s.profiles.some((p) => p.name === "Новый")).toBe(true);
    expect(s.characters.some((c) => c.name === "Гость")).toBe(true);
  });
});

describe("журнал комнаты", () => {
  it("не обрезает события и сохраняет их до архивации комнаты", () => {
    let s = fresh();
    s.events = [];
    for (let i = 0; i < 205; i += 1) s = run(s, action.rollDice());

    expect(s.events).toHaveLength(205);
    const firstId = s.events[0].id;

    const archived = run(s, action.createRoom());
    expect(archived.events).toHaveLength(1); // журнал новой комнаты
    expect(archived.history.p1[0].events).toHaveLength(205);
    expect(archived.history.p1[0].events[0].id).toBe(firstId);
  });
});

describe("сохранение и загрузка", () => {
  it("сохраняет и восстанавливает профили и персонажей", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const s = run(fresh(), action.setLevel("c1", 12));
    persistState(s, storage);
    const loaded = loadInitialState(storage);
    expect(loaded.profiles.length).toBe(4);
    expect(loaded.characters.find((c) => c.id === "c1")?.level).toBe(12);
    expect(loaded.screen).toBe("home");
  });
});

describe("battleDelta", () => {
  it("считает разницу между сторонами", () => {
    const s = run(fresh(), action.startBattle("c1", 16));
    expect(battleDelta(s, s.battle!)).toBe(heroTotal(s, s.battle!) - monsterTotal(s.battle!));
  });
});
