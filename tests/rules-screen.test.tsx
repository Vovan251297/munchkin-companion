// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RulesScreen } from "../src/screens/RulesScreen";
import { RULES } from "../src/model/constants";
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

  it("renders all rules articles, filters by query, clears search, and shows empty state", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    expect(screen.getByRole("heading", { name: "Справочник" })).toBeTruthy();
    for (const rule of RULES) {
      expect(screen.getByRole("heading", { name: rule.title })).toBeTruthy();
    }

    const input = screen.getByPlaceholderText("Расы, классы, бои...");
    fireEvent.change(input, { target: { value: "Эпик" } });

    expect(store.getState().rulesQuery).toBe("Эпик");
    expect(screen.getByText(/Найдено разделов:/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Эпические способности" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Бои и помощь" })).toBeNull();

    // Поиск по официальным эпическим способностям и правилам
    for (const [query, expectedHeading] of [
      ["Приручала", "Приручала"],
      ["Качок", "Качок"],
      ["Вышибаем дверь", "Вышибаем дверь!"],
      ["Старший", "Старших надо уважать"],
    ]) {
      fireEvent.change(input, { target: { value: query } });
      expect(screen.getByRole("heading", { name: expectedHeading })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: "Очистить поиск" }));
    expect(store.getState().rulesQuery).toBe("");
    expect(screen.getByRole("heading", { name: "Бои и помощь" })).toBeTruthy();

    fireEvent.change(input, { target: { value: "НесуществующийЗапрос" } });
    expect(screen.getByText("По запросу ничего не найдено")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Сбросить поиск" }));
    expect(store.getState().rulesQuery).toBe("");
    expect(screen.getByRole("heading", { name: "Уровни и бонусы" })).toBeTruthy();
  });

  it("returns to home and omits TavernDiceBar and TavernBottomNav when partyStarted is false", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    expect(document.querySelector(".tavern-dice-bar")).toBeNull();
    expect(document.querySelector(".tavern-bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });

  it("renders TavernDiceBar and TavernBottomNav with active Справочник tab and returns to table when partyStarted is true", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.go("rules"));

    render(<RulesScreen />);

    expect(document.querySelector(".tavern-dice-bar")).not.toBeNull();
    const bottomNav = document.querySelector(".tavern-bottom-nav");
    expect(bottomNav).not.toBeNull();

    const activeBtn = bottomNav?.querySelector('[aria-current="page"]');
    expect(activeBtn?.textContent).toContain("Справочник");

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("admin");
  });
});
