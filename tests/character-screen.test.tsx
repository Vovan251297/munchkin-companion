// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CharacterScreen } from "../src/screens/CharacterScreen";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupCharacter(role: "admin" | "player" = "admin", openOther = false) {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  store.dispatch(action.startParty());
  store.dispatch(action.setRole(role));
  const state = store.getState();
  const target = openOther
    ? state.characters.find((c) => c.name === "Лютик")!
    : state.characters.find((c) => c.profileId === state.localPlayerId)!;
  store.dispatch(action.openCharacter(target.id));
  store.dispatch(action.go("character"));
}

beforeEach(() => setupCharacter("admin"));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("CharacterScreen v0.4", () => {
  it("хост видит степперы уровня/бонуса, проклятие, пол/расу/класс и кнопку Начать бой", () => {
    render(<CharacterScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Уровень" }));
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Бонус" }));
    fireEvent.click(screen.getByRole("switch", { name: "Проклятие" }));
    fireEvent.click(screen.getByRole("button", { name: "Женский" }));
    fireEvent.click(screen.getByRole("switch", { name: "Полукровка" }));
    fireEvent.change(screen.getByLabelText("Раса 2"), { target: { value: "Эльф" } });
    fireEvent.click(screen.getByRole("switch", { name: "Суперманчкин" }));
    fireEvent.change(screen.getByLabelText("Класс 2"), { target: { value: "Вор" } });

    const c = store.getState().characters.find((x) => x.profileId === store.getState().localPlayerId)!;
    expect(c.level).toBe(2);
    expect(c.bonus).toBe(1);
    expect(c.cursed).toBe(true);
    expect(c.gender).toBe("Женский");
    expect(c.race2).toBe("Эльф");
    expect(c.cls2).toBe("Вор");

    fireEvent.click(screen.getByRole("button", { name: "Начать бой" }));
    expect(store.getState().battle?.heroId).toBe(c.id);
    expect(store.getState().screen).toBe("battle");
  });

  it("обычный игрок на своём персонаже вне боя меняет только пол, расу и класс", () => {
    setupCharacter("player");
    render(<CharacterScreen />);

    expect(screen.queryByRole("button", { name: "Увеличить: Уровень" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Увеличить: Бонус" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Проклятие" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Начать бой" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Женский" }));
    fireEvent.change(screen.getByLabelText("Раса"), { target: { value: "Дварф" } });
    fireEvent.click(screen.getByRole("switch", { name: "Полукровка" }));
    fireEvent.change(screen.getByLabelText("Раса 2"), { target: { value: "Эльф" } });

    const c = store.getState().characters.find((x) => x.profileId === store.getState().localPlayerId)!;
    expect(c.gender).toBe("Женский");
    expect(c.race).toBe("Дварф");
    expect(c.race2).toBe("Эльф");
  });

  it("обычный игрок во время своего активного боя или при просмотре чужого персонажа видит контролы заблокированными", () => {
    const hero = store.getState().characters.find((x) => x.profileId === store.getState().localPlayerId)!;
    store.dispatch(action.startBattle(hero.id));
    store.dispatch(action.setRole("player"));
    store.dispatch(action.openCharacter(hero.id));
    store.dispatch(action.go("character"));

    const { rerender } = render(<CharacterScreen />);
    expect(screen.getByRole("status")).toHaveTextContent(/Во время вашего боя/);
    expect(screen.getByRole("button", { name: "Женский" })).toBeDisabled();
    expect(screen.getByLabelText("Раса")).toBeDisabled();

    setupCharacter("player", true);
    rerender(<CharacterScreen />);
    expect(screen.getByRole("status")).toHaveTextContent(/только хост/);
    expect(screen.getByRole("button", { name: "Женский" })).toBeDisabled();
  });

  it("кнопка возврата возвращает на игровой экран или в lobby до старта партии", () => {
    const { rerender } = render(<CharacterScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("admin");

    store.dispatch(action.createRoom("Гимли"));
    const host = store.getState().characters[0];
    store.dispatch(action.openCharacter(host.id));
    store.dispatch(action.go("character"));
    rerender(<CharacterScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("lobby");
  });
});
