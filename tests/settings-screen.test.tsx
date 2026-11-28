// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../src/App";
import { SettingsScreen } from "../src/screens/SettingsScreen";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

describe("SettingsScreen & Tavern Toast (v0.4)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("omits dark-guild theme switcher and legacy role/profile selectors, and returns to home when partyStarted is false", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("settings"));

    render(<SettingsScreen />);

    expect(screen.getByRole("heading", { name: "Настройки" })).toBeTruthy();
    expect(screen.queryByText(/Тёмная гильдия/i)).toBeNull();
    expect(screen.queryByText(/Режим просмотра/i)).toBeNull();
    expect(document.querySelector(".tavern-dice-bar")).toBeNull();
    expect(document.querySelector(".tavern-bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });

  it("allows host to change party settings, timers, and clear local data with confirmation", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.go("settings"));

    render(<SettingsScreen />);

    expect(document.querySelector(".tavern-dice-bar")).not.toBeNull();
    const bottomNav = document.querySelector(".tavern-bottom-nav");
    expect(bottomNav).not.toBeNull();
    expect(bottomNav?.querySelector('[aria-current="page"]')?.textContent).toContain("Настройки");

    const epicSwitch = screen.getByRole("switch", { name: "Эпическая партия" });
    fireEvent.click(epicSwitch);
    expect(store.getState().settings.epic).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Победный уровень" }));
    expect(store.getState().settings.winLevel).toBe(21);

    fireEvent.click(screen.getByRole("switch", { name: "Таймер хода" }));
    expect(store.getState().settings.turnTimer).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Длительность хода" }));
    expect(store.getState().settings.turnSeconds).toBe(120);

    fireEvent.click(screen.getByRole("button", { name: "Сбросить локальные данные" }));
    expect(screen.getByRole("button", { name: "Подтвердить" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Подтвердить" }));
    expect(store.getState().toast).toBe("Локальные данные очищены");
  });

  it("renders read-only party settings for non-host player and returns to player table", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.setRole("player"));
    store.dispatch(action.go("settings"));

    render(<SettingsScreen />);

    expect(screen.getByText(/изменяет хост/i)).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Эпическая партия" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("player");
  });

  it("renders .tavern-toast--above-dock in App when partyStarted is true on settings", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.go("settings"));
    store.dispatch(action.toast("Настройки сохранены"));

    render(<App />);

    const toast = screen.getByRole("status");
    expect(toast.className).toContain("tavern-toast");
    expect(toast.className).toContain("tavern-toast--above-dock");
    expect(toast.textContent).toBe("Настройки сохранены");
  });
});
