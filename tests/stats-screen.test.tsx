// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StatsScreen } from "../src/screens/StatsScreen";
import { action } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import { store } from "../src/store/store";

describe("StatsScreen (v0.4 Tavern UI)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders pre-party stats from HomeScreen without TavernDiceBar or TavernBottomNav and goes back to home", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.setStatsTab("party"));
    store.dispatch(action.go("stats"));

    render(<StatsScreen />);

    expect(screen.getByRole("heading", { name: "Статистика" })).toBeTruthy();
    expect(screen.getByText("Активная партия ещё не начата")).toBeTruthy();
    expect(document.querySelector(".tavern-dice-bar")).toBeNull();
    expect(document.querySelector(".tavern-bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "За всё время" }));
    expect(screen.getByRole("heading", { name: "История партий" })).toBeTruthy();
    expect(screen.getByText("Прошлые партии (0)")).toBeTruthy();
    expect(screen.getByText("Завершённых партий пока нет")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });

  it("switches between Текущая партия and За всё время tabs and renders archived sessions", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.setStatsTab("party"));
    store.dispatch(action.go("stats"));

    render(<StatsScreen />);

    const partyTab = screen.getByRole("tab", { name: "Текущая партия" });
    const allTab = screen.getByRole("tab", { name: "За всё время" });

    expect(partyTab.getAttribute("aria-selected")).toBe("true");
    expect(allTab.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(allTab);

    expect(store.getState().statsTab).toBe("all");
    expect(screen.getByRole("heading", { name: "История партий" })).toBeTruthy();
    expect(screen.getByText("Прошлые партии (1)")).toBeTruthy();
    expect(document.querySelectorAll(".tavern-stats-session").length).toBe(1);

    fireEvent.click(screen.getByRole("tab", { name: "Текущая партия" }));
    expect(store.getState().statsTab).toBe("party");
    expect(screen.getByRole("heading", { name: "Статистика" })).toBeTruthy();
  });

  it("renders active party metrics, favorite traits, TavernDiceBar, and TavernBottomNav when partyStarted is true", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    const heroId = store.getState().characters[0].id;
    store.dispatch(action.startBattle(heroId, 16));
    store.dispatch(action.finishBattle("win"));
    store.dispatch(action.recordEvent("stolenGood", heroId));
    store.dispatch(action.setStatsTab("party"));
    store.dispatch(action.go("stats"));

    render(<StatsScreen />);

    expect(screen.getByText("Показатели")).toBeTruthy();
    expect(screen.getByText("Избранные характеристики")).toBeTruthy();
    expect(screen.getByText("Побед в боях")).toBeTruthy();
    expect(screen.getByText("Удачных краж")).toBeTruthy();
    expect(document.querySelector(".tavern-dice-bar")).not.toBeNull();
    expect(document.querySelector(".tavern-bottom-nav")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("journal");
  });

  it("shows accumulated all-time stats after delete-party when no active party remains", () => {
    store.replaceState(createInitialState(1_000));
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    const heroId = store.getState().characters[0].id;
    store.dispatch(action.startBattle(heroId, 5));
    store.dispatch(action.finishBattle("win"));
    store.dispatch(action.recordEvent("stolenGood", heroId));
    store.dispatch(action.finishParty([heroId]));

    const localId = store.getState().localPlayerId;
    const profilesBefore = store.getState().profiles;
    const historyBefore = store.getState().history;
    expect(historyBefore[localId]).toHaveLength(1);

    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.deleteParty());

    expect(store.getState().characters).toEqual([]);
    expect(store.getState().partyStarted).toBe(false);
    expect(store.getState().localPlayerId).toBe(localId);
    expect(store.getState().profiles).toEqual(profilesBefore);
    expect(store.getState().history).toEqual(historyBefore);

    store.dispatch(action.setStatsTab("all"));
    store.dispatch(action.go("stats"));
    render(<StatsScreen />);

    expect(screen.getByRole("heading", { name: "История партий" })).toBeTruthy();
    expect(screen.getByText("Прошлые партии (1)")).toBeTruthy();
    const metric = (label: string) =>
      screen.getByText(label).parentElement?.querySelector(".tavern-stats-tile-val")?.textContent;
    expect(metric("Всего боёв")).toBe("1");
    expect(metric("Побед в боях")).toBe("1");
    expect(metric("Удачных краж")).toBe("1");
    expect(metric("Всего партий")).toBe("1");
    expect(metric("Побед в партиях")).toBe("1");
  });
});
