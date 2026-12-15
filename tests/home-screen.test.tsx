// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HomeScreen } from "../src/screens/HomeScreen";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import { store } from "../src/store/store";
import { createDemoState } from "./fixtures";

function resetToFreshHome() {
  localStorage.clear();
  store.replaceState(createInitialState());
}

beforeEach(resetToFreshHome);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("HomeScreen v0.4", () => {
  it("рендерит логотип, 5 основных кнопок меню и не содержит элементов v0.3", () => {
    render(<HomeScreen />);

    expect(screen.getByAltText("Munchkin Companion")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Создать партию" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Подключиться" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "История партий" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Справочник" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Настройки" })).toBeInTheDocument();

    expect(screen.queryByText(/Мои персонажи/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Создать персонажа/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Новый персонаж/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Продолжить партию" })).toBeNull();
  });

  it("переключает экран по клику на каждую из 5 кнопок меню", () => {
    const { rerender } = render(<HomeScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Создать партию" }));
    expect(store.getState().screen).toBe("create-party");

    store.dispatch(action.go("home"));
    rerender(<HomeScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Подключиться" }));
    expect(store.getState().screen).toBe("join");

    store.dispatch(action.go("home"));
    rerender(<HomeScreen />);
    fireEvent.click(screen.getByRole("button", { name: "История партий" }));
    expect(store.getState().screen).toBe("stats");
    expect(store.getState().statsTab).toBe("all");

    store.dispatch(action.go("home"));
    rerender(<HomeScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Справочник" }));
    expect(store.getState().screen).toBe("rules");

    store.dispatch(action.go("home"));
    rerender(<HomeScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
    expect(store.getState().screen).toBe("settings");
  });

  it("показывает кнопку «Продолжить партию» при активной партии и скрывает dice-toolbar/bottom-nav на home", () => {
    store.replaceState({ ...createDemoState(), screen: "home", role: "admin", partyStarted: true });

    const { container } = render(<App />);

    expect(container.querySelector(".dice-toolbar")).toBeNull();
    expect(container.querySelector(".bottom-nav")).toBeNull();

    const continueBtn = screen.getByRole("button", { name: "Продолжить партию" });
    expect(continueBtn).toBeInTheDocument();

    fireEvent.click(continueBtn);
    expect(store.getState().screen).toBe("admin");
  });

  it("кнопка «Продолжить партию» ведёт обычного игрока на player, а при активном бое — на battle", () => {
    store.replaceState({ ...createDemoState(), screen: "home", role: "player", partyStarted: true });

    const { rerender } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Продолжить партию" }));
    expect(store.getState().screen).toBe("player");

    const heroId = store.getState().characters[0].id;
    store.dispatch(action.setRole("admin"));
    store.dispatch(action.startBattle(heroId, 16));
    store.dispatch(action.setRole("player"));
    store.dispatch(action.go("home"));
    rerender(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Продолжить партию" }));
    expect(store.getState().screen).toBe("battle");
  });
});
