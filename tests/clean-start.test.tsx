// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import { store } from "../src/store/store";

describe("чистый первый запуск", () => {
  beforeEach(() => {
    window.localStorage.clear();
    store.replaceState(createInitialState());
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("главный экран без активной партии не показывает «Продолжить партию»", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Создать партию" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Подключиться" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "История партий" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Справочник" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Настройки" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Продолжить партию" })).toBeNull();
  });

  it("из чистого состояния открываются статистика, настройки и создание первой партии", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "История партий" }));
    expect(store.getState().screen).toBe("stats");
    expect(screen.getByText("Завершённых партий пока нет")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
    fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
    expect(store.getState().screen).toBe("settings");
    expect(screen.queryByRole("button", { name: "Сбросить партию" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Удалить партию" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
    fireEvent.click(screen.getByRole("button", { name: "Создать партию" }));
    expect(store.getState().screen).toBe("create-party");

    fireEvent.change(screen.getByLabelText("Имя в партии"), { target: { value: "Алекс" } });
    fireEvent.click(screen.getByRole("button", { name: "Создать партию" }));

    expect(store.getState().partyStarted).toBe(false);
    expect(store.getState().screen).toBe("lobby");
    expect(store.getState().roomCode).not.toBe("");
    expect(store.getState().characters).toHaveLength(1);
    expect(store.getState().characters[0].name).toBe("Алекс");
  });
});
