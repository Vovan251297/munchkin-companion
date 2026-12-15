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

  it("shows both reset and delete party buttons for admin, only delete for player, and hides card when no active party", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.go("settings"));

    const { rerender } = render(<SettingsScreen />);
    expect(screen.getByRole("heading", { name: "Управление партией" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Сбросить партию" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Удалить партию" })).toBeTruthy();

    store.dispatch(action.setRole("player"));
    rerender(<SettingsScreen />);
    expect(screen.getByRole("heading", { name: "Управление партией" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Сбросить партию" })).toBeNull();
    expect(screen.getByRole("button", { name: "Удалить партию" })).toBeTruthy();

    store.dispatch(action.deleteParty());
    store.dispatch(action.go("settings"));
    rerender(<SettingsScreen />);
    expect(screen.queryByRole("heading", { name: "Управление партией" })).toBeNull();
  });

  it("resets party progress with confirmation and preserves room, and deletes party without history", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    const hero = store.getState().characters[0];
    const roomBefore = store.getState().roomCode;
    const historyBefore = store.getState().history;
    store.dispatch(action.setLevel(hero.id, 6));
    store.dispatch(action.startBattle(hero.id, 16));
    store.dispatch(action.go("settings"));

    render(<SettingsScreen />);

    // Отмена сброса не меняет состояние
    fireEvent.click(screen.getByRole("button", { name: "Сбросить партию" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Сбросить партию?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().characters[0].level).toBe(6);
    expect(store.getState().battle).not.toBeNull();

    // Подтверждение сброса обнуляет уровень и бой, но сохраняет комнату
    fireEvent.click(screen.getByRole("button", { name: "Сбросить партию" }));
    fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().characters[0].level).toBe(1);
    expect(store.getState().battle).toBeNull();
    expect(store.getState().roomCode).toBe(roomBefore);

    // Подтверждение удаления переводит на home, очищает комнату/персонажей и не пишет в историю
    fireEvent.click(screen.getByRole("button", { name: "Удалить партию" }));
    expect(screen.getByRole("heading", { name: "Удалить партию?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    expect(store.getState().screen).toBe("home");
    expect(store.getState().roomCode).toBe("");
    expect(store.getState().characters).toHaveLength(0);
    expect(store.getState().history).toEqual(historyBefore);
  });

  it("renders theme switcher with all 4 themes even without active party and updates dataset.theme", () => {
    store.dispatch(action.deleteParty());
    store.dispatch(action.go("settings"));

    render(<SettingsScreen />);

    expect(screen.getByRole("heading", { name: "Оформление" })).toBeTruthy();
    const tavernBtn = screen.getByRole("button", { name: /Таверна/ });
    const dungeonBtn = screen.getByRole("button", { name: /Подземелье/ });
    const emeraldBtn = screen.getByRole("button", { name: /Изумрудный лес/ });
    const arcaneBtn = screen.getByRole("button", { name: /Тайная башня/ });

    expect(tavernBtn).toBeTruthy();
    expect(dungeonBtn).toBeTruthy();
    expect(emeraldBtn).toBeTruthy();
    expect(arcaneBtn).toBeTruthy();

    fireEvent.click(dungeonBtn);
    expect(document.documentElement.dataset.theme).toBe("dungeon");
    expect(dungeonBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(emeraldBtn);
    expect(document.documentElement.dataset.theme).toBe("emerald");
    expect(emeraldBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(arcaneBtn);
    expect(document.documentElement.dataset.theme).toBe("arcane");
    expect(arcaneBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(tavernBtn);
    expect(document.documentElement.dataset.theme).toBe("tavern");
    expect(tavernBtn.getAttribute("aria-pressed")).toBe("true");
  });
});
