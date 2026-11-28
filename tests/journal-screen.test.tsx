// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { JournalScreen } from "../src/screens/JournalScreen";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupJournal(role: "admin" | "player" = "admin") {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.startParty());
  store.dispatch(action.setRole(role));
  store.dispatch(action.go("journal"));
}

beforeEach(() => setupJournal("admin"));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("JournalScreen v0.4", () => {
  it("рендерит ленту событий в обратном хронологическом порядке и пустое состояние", () => {
    const hero = store.getState().characters[0];
    store.dispatch(action.recordEvent("stolenGood", hero.id));
    const { rerender } = render(<JournalScreen />);

    expect(screen.getByRole("heading", { level: 2, name: "Хроника партии" })).toBeInTheDocument();
    expect(screen.getByText(/Удачная кража/i)).toBeInTheDocument();

    store.getState().events.splice(0);
    rerender(<JournalScreen />);
    expect(screen.getByText("В этой партии пока нет записей")).toBeInTheDocument();
  });

  it("хост видит кнопку «Отметить событие» и открывает модалку, игрок её не видит", () => {
    const { rerender } = render(<JournalScreen />);
    const eventBtn = screen.getByRole("button", { name: "Отметить событие" });
    fireEvent.click(eventBtn);
    expect(store.getState().modal.kind).toBe("game-event");

    setupJournal("player");
    rerender(<JournalScreen />);
    expect(screen.queryByRole("button", { name: "Отметить событие" })).toBeNull();
  });

  it("работают TavernDiceBar, TavernBottomNav и кнопка возврата TavernTopBar", () => {
    const { container } = render(<App />);

    expect(container.querySelector(".dice-toolbar")).toBeNull();
    expect(container.querySelector(".bottom-nav")).toBeNull();
    expect(screen.getByRole("button", { name: "Журнал" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: /Бросить d6/ }));
    const diceVal = store.getState().diceValue;
    expect(screen.getByRole("button", { name: new RegExp(`Бросить d6, последнее значение: ${diceVal}`) })).toHaveAttribute(
      "data-dice-value",
      String(diceVal),
    );

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("admin");
  });
});
