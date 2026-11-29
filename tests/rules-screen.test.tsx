// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RulesScreen } from "../src/screens/RulesScreen";
import { RULE_SECTIONS, getRulesBySection } from "../src/model/rulesCatalog";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

describe("RulesScreen (v0.4 Tavern UI)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    store.dispatch(action.setRulesQuery(""));
  });

  afterEach(() => {
    cleanup();
  });

  it("renders 5 categorized sections on entry without dumping all articles at once", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    expect(screen.getByRole("heading", { name: "Справочник" })).toBeTruthy();
    for (const section of RULE_SECTIONS) {
      expect(screen.getByRole("button", { name: new RegExp(section.title) })).toBeTruthy();
    }
    expect(screen.queryByRole("heading", { name: "Подготовка и старт" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Человек" })).toBeNull();
  });

  it("opens Races with 8 races and epic callouts, returns via 'Все разделы' and topbar Back", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    fireEvent.click(screen.getByRole("button", { name: /Расы/ }));
    expect(screen.getByRole("button", { name: /Все разделы/ })).toBeTruthy();
    const races = getRulesBySection("races");
    expect(races).toHaveLength(8);
    for (const race of races) {
      expect(screen.getByRole("heading", { name: race.title })).toBeTruthy();
    }
    expect(screen.getByText(/Эпическая способность \(10\+ ур\.\): Приручала/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Все разделы/ }));
    expect(screen.getByRole("button", { name: /Общие правила/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Человек" })).toBeNull();

    // Внутри раздела кнопка «Назад» в шапке возвращает к 5 разделам
    fireEvent.click(screen.getByRole("button", { name: /Классы/ }));
    expect(screen.getByRole("heading", { name: "Воин" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(screen.getByRole("button", { name: /Общие правила/ })).toBeTruthy();
    expect(store.getState().screen).toBe("rules");
  });

  it("separates Epic rules, Edition 2.0 and General 1.0 properly", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    // Эпик правила — только игровые правила, без рас и классов
    fireEvent.click(screen.getByRole("button", { name: /Эпик правила/ }));
    expect(screen.getByRole("heading", { name: /10–20 уровни/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Человек" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Воин" })).toBeNull();

    // Правила 2.0 — есть «Подслушать под дверью»
    fireEvent.click(screen.getByRole("button", { name: /Все разделы/ }));
    fireEvent.click(screen.getByRole("button", { name: /Правила 2\.0/ }));
    expect(screen.getByRole("heading", { name: "4 фазы хода 2.0" })).toBeTruthy();
    expect(screen.getAllByText(/Подслушать под дверью/).length).toBeGreaterThan(0);

    // Общие правила 1.0 — нет «Подслушать под дверью»
    fireEvent.click(screen.getByRole("button", { name: /Все разделы/ }));
    fireEvent.click(screen.getByRole("button", { name: /Общие правила/ }));
    expect(screen.getByRole("heading", { name: "Фазы хода (3 фазы)" })).toBeTruthy();
    expect(screen.queryByText(/Подслушать под дверью/)).toBeNull();
  });

  it("performs global search across all 5 sections with section badges and empty state", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    const input = screen.getByLabelText("Поиск по справочнику");
    fireEvent.change(input, { target: { value: "Качок" } });
    expect(store.getState().rulesQuery).toBe("Качок");
    expect(screen.getByRole("heading", { name: "Воин" })).toBeTruthy();
    expect(screen.getByText("Классы")).toBeTruthy();

    fireEvent.change(input, { target: { value: "Приручала" } });
    expect(screen.getByRole("heading", { name: "Человек" })).toBeTruthy();
    expect(screen.getByText("Расы")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Очистить поиск" }));
    expect(store.getState().rulesQuery).toBe("");
    expect(screen.getByRole("button", { name: /Общие правила/ })).toBeTruthy();

    fireEvent.change(input, { target: { value: "НесуществующийЗапрос" } });
    expect(screen.getByRole("heading", { name: "Ничего не найдено" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Сбросить поиск" }));
    expect(store.getState().rulesQuery).toBe("");
  });

  it("returns to home when partyStarted is false and to admin with dock when partyStarted is true", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    const { rerender } = render(<RulesScreen />);
    expect(document.querySelector(".tavern-dice-bar")).toBeNull();
    expect(document.querySelector(".tavern-bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");

    store.dispatch(action.startParty());
    store.dispatch(action.go("rules"));
    rerender(<RulesScreen />);

    expect(document.querySelector(".tavern-dice-bar")).not.toBeNull();
    const bottomNav = document.querySelector(".tavern-bottom-nav");
    expect(bottomNav?.querySelector('[aria-current="page"]')?.textContent).toContain("Справочник");

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("admin");
  });
});
