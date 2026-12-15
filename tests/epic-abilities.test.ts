// Чистый справочник эпических правил и селектор способностей персонажа.
import { describe, expect, it } from "vitest";
import { CLASSES, NO_CLASS, RACES } from "../src/model/constants";
import { defaultSettings, makeChar } from "../src/model/state";
import {
  EPIC_ABILITIES,
  EPIC_CLASS_ABILITIES,
  EPIC_ENHANCERS,
  EPIC_RACE_ABILITIES,
  EPIC_RULE_SECTIONS,
  getCharacterEpicAbilities,
  getEpicClassAbility,
  getEpicRaceAbility,
  type EpicCharacterLike,
} from "../src/model/epicAbilities";

const epicSettings = { ...defaultSettings, epic: true };
const normalSettings = { ...defaultSettings, epic: false };

function epicChar(overrides: Partial<EpicCharacterLike> = {}): EpicCharacterLike {
  return {
    ...makeChar("char-1", "Герой", "profile-1"),
    level: 10,
    ...overrides,
  };
}

function idsOf(abilities: readonly { id: string }[]): string[] {
  return abilities.map((ability) => ability.id);
}

describe("справочник эпических правил", () => {
  it("покрывает все расы и классы приложения и три усилителя", () => {
    expect(EPIC_RACE_ABILITIES.map((ability) => ability.sourceName)).toEqual([...RACES]);
    expect(EPIC_CLASS_ABILITIES.map((ability) => ability.sourceName)).toEqual(
      CLASSES.filter((name) => name !== NO_CLASS),
    );
    expect(EPIC_ENHANCERS.map((ability) => ability.sourceName)).toEqual([
      "Старший",
      "Элитный",
      "Легендарный",
    ]);
    expect(EPIC_ENHANCERS.every((ability) => ability.kind === "enhancer")).toBe(true);
    expect(EPIC_ABILITIES).toHaveLength(14);
  });

  it("даёт официальные названия способностей, включая Приручалу у человека", () => {
    expect(getEpicRaceAbility("Человек")?.title).toBe("Приручала");
    expect(getEpicRaceAbility("Эльф")?.title).toBe("Подстрелка");
    expect(getEpicRaceAbility("Дварф")?.title).toBe("Длань господня");
    expect(getEpicRaceAbility("Халфлинг")?.title).toBe("Барыга");
    expect(getEpicRaceAbility("Орк")?.title).toBe("Харчкин");
    expect(getEpicRaceAbility("Гном")?.title).toBe("Пройдоха");
    expect(getEpicRaceAbility("Гном")?.description).toContain("две карты сокровищ");
    expect(getEpicClassAbility("Воин")?.title).toBe("Качок");
    expect(getEpicClassAbility("Вор")?.title).toBe("Грабёж средь бела дня");
    expect(getEpicClassAbility("Волшебник")?.title).toBe("Избежитель");
    expect(getEpicClassAbility("Клирик")?.title).toBe("Мольба о чуде");
    expect(getEpicClassAbility("Бард")?.title).toBe("Бардова пруха");
    expect(getEpicRaceAbility("Человек")?.description).toContain("питомца");
    expect(getEpicClassAbility("Воин")?.description).toContain("две большие шмотки");
  });

  it("содержит общие правила: уровни, победу, 4 шага, скакунов и советы", () => {
    const byId = new Map(EPIC_RULE_SECTIONS.map((section) => [section.id, section]));
    expect(byId.has("epic-game")).toBe(true);
    expect(byId.get("winning-the-game")?.body.join(" ")).toContain(
      "19 и 20-й уровни можно только за убийство монстра",
    );
    expect(byId.get("mixing-sets")?.body.join(" ")).toContain("скакунам");

    const door = byId.get("kick-down-the-door");
    expect(door?.body).toHaveLength(5);
    expect(door?.body[1]).toContain("1) Сначала срабатывают ловушки");
    expect(door?.body[4]).toContain("4) Монстры и монстр-бонусы");

    expect(byId.get("epic-steeds")?.body.join(" ")).toContain(
      "дополнительную большую шмотку",
    );
    expect(byId.get("epic-play-tips")?.body.join(" ")).toContain("Не умирай");
  });
});

describe("getCharacterEpicAbilities", () => {
  it("возвращает [] вне эпической партии и на уровнях ниже 10", () => {
    const character = epicChar({ race: "Человек", cls: "Воин" });
    expect(getCharacterEpicAbilities(character, normalSettings)).toEqual([]);
    expect(getCharacterEpicAbilities({ ...character, level: 9 }, epicSettings)).toEqual([]);
    expect(getCharacterEpicAbilities({ ...character, level: 0 }, epicSettings)).toEqual([]);
    expect(getCharacterEpicAbilities({ ...character, level: -5 }, epicSettings)).toEqual([]);
  });

  it("на 10-м уровне собирает способности расы и класса, включая Человека", () => {
    const human = getCharacterEpicAbilities(
      epicChar({ race: "Человек", cls: "Воин" }),
      epicSettings,
    );
    expect(idsOf(human)).toEqual(["race-human", "class-warrior"]);
    expect(human[0].title).toBe("Приручала");

    const gnome = getCharacterEpicAbilities(
      epicChar({ race: "Гном", cls: NO_CLASS }),
      epicSettings,
    );
    expect(idsOf(gnome)).toEqual(["race-gnome"]);
    expect(gnome[0].title).toBe("Пройдоха");
    expect(getCharacterEpicAbilities({ ...epicChar({ race: "Гном", cls: NO_CLASS }), level: 9 }, epicSettings)).toEqual([]);
    expect(getCharacterEpicAbilities(epicChar({ race: "Гном", cls: NO_CLASS }), normalSettings)).toEqual([]);

    const elfRogue = getCharacterEpicAbilities(
      epicChar({ level: 19, race: "Эльф", cls: "Вор" }),
      epicSettings,
    );
    expect(idsOf(elfRogue)).toEqual(["race-elf", "class-rogue"]);
  });

  it("не даёт способностей за «Без класса» и неизвестные значения", () => {
    const humanOnly = getCharacterEpicAbilities(
      epicChar({ race: "Человек", cls: NO_CLASS }),
      epicSettings,
    );
    expect(idsOf(humanOnly)).toEqual(["race-human"]);

    const ignored = getCharacterEpicAbilities(
      epicChar({
        race: "Неизвестная раса",
        race2: "Тролль",
        halfBlood: true,
        cls: NO_CLASS,
        cls2: "Неизвестный класс",
        superMunchkin: true,
      }),
      epicSettings,
    );
    expect(ignored).toEqual([]);
  });

  it("учитывает вторую расу только при Полукровке", () => {
    const character = epicChar({
      race: "Эльф",
      race2: "Орк",
      cls: "Воин",
      halfBlood: false,
    });
    expect(idsOf(getCharacterEpicAbilities(character, epicSettings))).toEqual([
      "race-elf",
      "class-warrior",
    ]);
    expect(
      idsOf(getCharacterEpicAbilities({ ...character, halfBlood: true }, epicSettings)),
    ).toEqual(["race-elf", "race-orc", "class-warrior"]);
  });

  it("учитывает второй класс только при Суперманчкине", () => {
    const character = epicChar({
      race: "Дварф",
      cls: "Воин",
      cls2: "Волшебник",
      superMunchkin: false,
    });
    expect(idsOf(getCharacterEpicAbilities(character, epicSettings))).toEqual([
      "race-dwarf",
      "class-warrior",
    ]);
    expect(
      idsOf(getCharacterEpicAbilities({ ...character, superMunchkin: true }, epicSettings)),
    ).toEqual(["race-dwarf", "class-warrior", "class-wizard"]);
  });

  it("не дублирует способности при одинаковых слотах и мгновенно реагирует на понижение уровня", () => {
    const character = epicChar({
      level: 20,
      race: "Эльф",
      race2: "Эльф",
      halfBlood: true,
      cls: "Воин",
      cls2: "Воин",
      superMunchkin: true,
    });
    expect(idsOf(getCharacterEpicAbilities(character, epicSettings))).toEqual([
      "race-elf",
      "class-warrior",
    ]);
    expect(getCharacterEpicAbilities({ ...character, level: 9 }, epicSettings)).toEqual([]);
  });
});
