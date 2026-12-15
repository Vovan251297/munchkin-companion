// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TableScreen } from "../src/screens/TableScreen";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupTable(role: "admin" | "player" = "admin") {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  store.dispatch(action.startParty());
  store.dispatch(action.setRole(role));
  store.dispatch(action.go(role));
}

beforeEach(() => setupTable("admin"));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("TableScreen v0.4", () => {
  it("хост-игрок видит своего героя с бейджами Хост/Вы, степперы уровня/бонуса, проклятие и старт боя", () => {
    render(<TableScreen />);

    expect(screen.getByText("Ваш герой")).toBeInTheDocument();
    expect(screen.getByText("Хост")).toBeInTheDocument();
    expect(screen.getByText("Вы")).toBeInTheDocument();
    expect(screen.getByText("Стол (1)")).toBeInTheDocument();
    expect(screen.getByText("Лютик")).toBeInTheDocument();

    // Парные плашки уровня и общей силы на карточке героя и в списке стола
    expect(screen.getByTestId("hero-level-badge")).toHaveTextContent("1");
    expect(screen.getByTestId("hero-level-badge")).toHaveTextContent("Уровень");
    expect(screen.getByTestId("hero-power-badge")).toHaveTextContent("1");
    expect(screen.getByTestId("hero-power-badge")).toHaveTextContent("Общая сила");
    expect(screen.getAllByLabelText("Уровень 1")).toHaveLength(2);
    expect(screen.getByLabelText("Сила 1")).toBeInTheDocument();

    // Отсутствует кнопка «Следующий ход»
    expect(screen.queryByRole("button", { name: /Следующий ход|Передать ход/i })).toBeNull();

    // Изменение уровня, бонуса и проклятия своего героя
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Уровень" }));
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Бонус" }));
    fireEvent.click(screen.getByRole("button", { name: "Проклятие" }));

    expect(screen.getByTestId("hero-level-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("hero-power-badge")).toHaveTextContent("3");

    const myChar = store.getState().characters.find((c) => c.profileId === store.getState().localPlayerId)!;
    expect(myChar.level).toBe(2);
    expect(myChar.bonus).toBe(1);
    expect(myChar.cursed).toBe(true);
    expect(screen.getByText("Проклят")).toBeInTheDocument();
  });

  it("обычный игрок не видит кнопок уровня/бонуса/проклятия/старта боя и может открыть свою карточку", () => {
    setupTable("player");
    render(<TableScreen />);

    expect(screen.queryByRole("button", { name: "Увеличить: Уровень" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Увеличить: Бонус" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Проклятие" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Начать бой" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Увеличить уровень:/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Настроить пол, расу и класс" }));
    expect(store.getState().screen).toBe("character");
  });

  it("сила монстров в карточке боя подписана как бой с монстром/монстрами", () => {
    const hero = store
      .getState()
      .characters.find((c) => c.profileId === store.getState().localPlayerId)!;

    store.dispatch(action.startBattle(hero.id, 16));
    store.dispatch(action.go("admin"));
    const first = render(<TableScreen />);
    expect(screen.getByText(/бой с монстром силой 16/)).toBeInTheDocument();
    first.unmount();

    store.dispatch(action.addMonster(6));
    store.dispatch(action.go("admin"));
    render(<TableScreen />);
    expect(screen.getByText(/бой с монстрами силой 22/)).toBeInTheDocument();
  });

  it("TavernDiceBar бросает кубик d6, а TavernBottomNav переключает экраны", () => {
    const { container, rerender } = render(<App />);

    // На экране стола не рендерятся старые .dice-toolbar и .bottom-nav
    expect(container.querySelector(".dice-toolbar")).toBeNull();
    expect(container.querySelector(".bottom-nav")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Бросить d6/ }));
    const diceVal = store.getState().diceValue;
    expect(diceVal).toBeGreaterThanOrEqual(1);
    expect(diceVal).toBeLessThanOrEqual(6);
    expect(screen.getByRole("button", { name: new RegExp(`Бросить d6, последнее значение: ${diceVal}`) })).toHaveAttribute(
      "data-dice-value",
      String(diceVal),
    );

    fireEvent.click(screen.getByRole("button", { name: "Журнал" }));
    expect(store.getState().screen).toBe("journal");

    store.dispatch(action.go("admin"));
    rerender(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Справочник" }));
    expect(store.getState().screen).toBe("rules");

    store.dispatch(action.go("admin"));
    rerender(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Настройки" }));
    expect(store.getState().screen).toBe("settings");
  });
});
