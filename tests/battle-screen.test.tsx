// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BattleScreen } from "../src/screens/BattleScreen";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupBattle(role: "admin" | "player" = "admin", start = true) {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  store.dispatch(action.startParty());
  if (start) {
    const hero = store.getState().characters[0];
    store.dispatch(action.toggleCurse(hero.id));
    store.dispatch(action.startBattle(hero.id, 16));
  }
  store.dispatch(action.setRole(role));
  store.dispatch(action.go("battle"));
}

beforeEach(() => setupBattle("admin", true));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("BattleScreen v0.4", () => {
  it("показывает пустое состояние при battle === null и возвращает к столу", () => {
    setupBattle("admin", false);
    render(<BattleScreen />);

    expect(screen.getByRole("heading", { level: 2, name: "Бой не идёт" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Вернуться к столу" }));
    expect(store.getState().screen).toBe("admin");
  });

  it("хост видит обе стороны, нейтральную разницу сил, проклятие, модификаторы и кнопки управления", () => {
    render(<BattleScreen />);

    expect(screen.getByText("Сторона игроков")).toBeInTheDocument();
    expect(screen.getByText("Сторона монстров (1)")).toBeInTheDocument();
    expect(screen.getByText("Проклят")).toBeInTheDocument();
    expect(screen.getByTestId("delta-value")).toHaveTextContent("−15");
    expect(screen.queryByText(/Победа|Поражение/i)).toBeNull();

    expect(screen.getByRole("button", { name: "Добавить помощника" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Добавить монстра" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Бонус" }));
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Штраф монстров" }));
    expect(store.getState().battle?.heroBonus).toBe(1);
    expect(store.getState().battle?.monsterDebuff).toBe(1);
    expect(screen.getByTestId("delta-value")).toHaveTextContent("−13");

    fireEvent.click(screen.getByRole("button", { name: "Завершить бой" }));
    expect(store.getState().modal).toEqual({ kind: "result" });
  });

  it("обычный игрок видит табло и модификаторы только для чтения, без кнопок хоста", () => {
    setupBattle("player", true);
    render(<BattleScreen />);

    expect(screen.getByTestId("delta-value")).toHaveTextContent("−15");
    expect(screen.getAllByText("Бонус: +0")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Добавить помощника" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Добавить монстра" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Увеличить: Бонус" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Завершить бой" })).toBeNull();
  });

  it("работают TavernDiceBar и TavernBottomNav без старых .dice-toolbar/.bottom-nav", () => {
    const { container } = render(<App />);

    expect(container.querySelector(".dice-toolbar")).toBeNull();
    expect(container.querySelector(".bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Бросить d6/ }));
    const diceVal = store.getState().diceValue;
    expect(screen.getByRole("button", { name: new RegExp(`Бросить d6, последнее значение: ${diceVal}`) })).toHaveAttribute(
      "data-dice-value",
      String(diceVal),
    );

    fireEvent.click(screen.getByRole("button", { name: "Стол" }));
    expect(store.getState().screen).toBe("admin");
  });
});
