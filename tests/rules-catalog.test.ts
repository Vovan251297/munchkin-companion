// Справочник правил: 5 разделов, границы 1.0 / 2.0 / эпики и согласование с epicAbilities.
import { describe, expect, it } from "vitest";
import { EPIC_CLASS_ABILITIES, EPIC_RACE_ABILITIES } from "../src/model/epicAbilities";
import {
  RULES_CATALOG,
  RULE_SECTIONS,
  getRuleSectionMeta,
  getRulesBySection,
  searchRulesCatalog,
  type RuleEntry,
  type RuleSectionId,
} from "../src/model/rulesCatalog";

function textOf(entries: readonly RuleEntry[]): string {
  return entries
    .map((entry) =>
      [
        entry.title,
        entry.badge ?? "",
        entry.summary,
        entry.epicTitle ?? "",
        entry.epicBody ?? "",
        ...entry.keywords,
      ].join(" "),
    )
    .join(" ");
}

function lower(value: string): string {
  return value.toLocaleLowerCase("ru-RU");
}

describe("RULES_CATALOG", () => {
  it("содержит ровно 5 разделов в заданном порядке с точными заголовками", () => {
    expect(RULE_SECTIONS.map((section) => section.id)).toEqual<RuleSectionId[]>([
      "general",
      "edition2",
      "epic",
      "races",
      "classes",
    ]);
    expect(RULE_SECTIONS.map((section) => section.title)).toEqual([
      "Общие правила",
      "Правила 2.0",
      "Эпик правила",
      "Расы",
      "Классы",
    ]);
    expect(RULE_SECTIONS.map((section) => section.subtitle)).toEqual([
      "Классический Манчкин: ход, бой, шмотки и победа",
      "Вторая редакция: монеты, роли, подслушивание и стаи",
      "Уровни 10–20, две двери, скакуны и победа",
      "Все 8 классических рас и их эпические способности",
      "Все 6 классических классов и их эпические способности",
    ]);
    expect(getRuleSectionMeta("epic").title).toBe("Эпик правила");
    expect(RULES_CATALOG.every((entry) => RULE_SECTIONS.some((s) => s.id === entry.section))).toBe(
      true,
    );
  });

  it("различает классическую 1-ю редакцию и правила 2.0", () => {
    const general = lower(textOf(getRulesBySection("general")));
    const edition2 = lower(textOf(getRulesBySection("edition2")));

    expect(general).not.toContain("подслушать под дверью");
    expect(edition2).toContain("подслушать под дверью");
    expect(general).toContain("3 фазы");
    expect(edition2).toContain("4 фазы хода 2.0");
    expect(edition2).toContain("500 gp");
    expect(edition2).toContain("стаи");
  });

  it("в разделе epic только игровые механики 10–20 уровней", () => {
    const epic = getRulesBySection("epic");
    const text = lower(textOf(epic));

    expect(epic.length).toBeGreaterThan(0);
    expect(epic.every((entry) => entry.epicTitle === undefined && entry.epicBody === undefined)).toBe(
      true,
    );
    expect(text).toContain("вышибаем дверь");
    expect(text).toContain("двери");
    expect(text).toContain("скакун");
    expect(text).toContain("19-й и 20-й");

    const abilityTitles = [...EPIC_RACE_ABILITIES, ...EPIC_CLASS_ABILITIES].map((a) => a.title);
    for (const title of abilityTitles) {
      expect(epic.some((entry) => entry.title === title)).toBe(false);
      expect(epic.some((entry) => entry.epicTitle === title)).toBe(false);
    }
  });

  it("описывает все 8 классических рас с базовым и эпическим свойством", () => {
    const races = getRulesBySection("races");
    expect(races.map((entry) => entry.title)).toEqual([
      "Человек",
      "Дварф",
      "Эльф",
      "Хафлинг",
      "Орк",
      "Гном",
      "Кентавр",
      "Ящерко",
    ]);

    for (const entry of races) {
      expect(entry.section).toBe("races");
      expect(entry.badge?.trim()).toBeTruthy();
      expect(entry.summary.trim()).toBeTruthy();
      expect(entry.epicTitle?.trim()).toBeTruthy();
      expect(entry.epicBody?.trim()).toBeTruthy();
    }
  });

  it("описывает все 6 классических классов с базовым и эпическим свойством", () => {
    const classes = getRulesBySection("classes");
    expect(classes.map((entry) => entry.title)).toEqual([
      "Воин",
      "Волшебник",
      "Вор",
      "Клирик",
      "Бард",
      "Следопыт",
    ]);

    for (const entry of classes) {
      expect(entry.section).toBe("classes");
      expect(entry.badge?.trim()).toBeTruthy();
      expect(entry.summary.trim()).toBeTruthy();
      expect(entry.epicTitle?.trim()).toBeTruthy();
      expect(entry.epicBody?.trim()).toBeTruthy();
    }
  });

  it("эпические способности 5 базовых рас и 5 базовых классов совпадают с epicAbilities", () => {
    for (const ability of EPIC_RACE_ABILITIES) {
      const found = searchRulesCatalog(ability.title);
      expect(
        found.some(
          (entry) =>
            entry.section === "races" &&
            entry.epicTitle === ability.title &&
            entry.epicBody === ability.description,
        ),
      ).toBe(true);
    }

    for (const ability of EPIC_CLASS_ABILITIES) {
      const found = searchRulesCatalog(ability.title);
      expect(
        found.some(
          (entry) =>
            entry.section === "classes" &&
            entry.epicTitle === ability.title &&
            entry.epicBody === ability.description,
        ),
      ).toBe(true);
    }
  });

  it("ищет по всем полям, регистронезависимо и с ограничением разделом", () => {
    expect(searchRulesCatalog("")).toHaveLength(RULES_CATALOG.length);
    expect(searchRulesCatalog("   ")).toHaveLength(RULES_CATALOG.length);
    expect(searchRulesCatalog("", "general")).toHaveLength(getRulesBySection("general").length);

    expect(searchRulesCatalog("ЭЛЬФ", "races").map((entry) => entry.title)).toEqual(["Эльф"]);
    expect(
      searchRulesCatalog("Набор 8: В хвост и в гриву", "races").map((entry) => entry.title),
    ).toEqual(["Кентавр", "Ящерко"]);
    expect(searchRulesCatalog("хладнокровный").map((entry) => entry.title)).toContain("Ящерко");
    expect(searchRulesCatalog("Качок", "classes").map((entry) => entry.title)).toEqual(["Воин"]);
    expect(searchRulesCatalog("питомца", "races").map((entry) => entry.title)).toEqual([
      "Человек",
    ]);
    expect(searchRulesCatalog("hordes", "edition2").map((entry) => entry.title)).toEqual([
      "Стаи и бой 2.0",
    ]);

    expect(searchRulesCatalog("Подслушать под дверью", "general")).toEqual([]);
    expect(searchRulesCatalog("подслушать под дверью", "edition2").length).toBeGreaterThan(0);
  });
});
