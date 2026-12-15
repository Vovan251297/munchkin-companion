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

    expect(screen.getByTestId("char-level-badge")).toHaveTextContent("1");
    expect(screen.getByTestId("char-level-badge")).toHaveTextContent("Уровень");
    expect(screen.getByTestId("char-power-badge")).toHaveTextContent("1");
    expect(screen.getByTestId("char-power-badge")).toHaveTextContent("Общая сила");

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Уровень" }));
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Бонус" }));
    expect(screen.getByTestId("char-level-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("char-power-badge")).toHaveTextContent("3");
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
    // Проклятый герой: сначала обязательное предупреждение, бой ещё не создан.
    expect(store.getState().battle).toBeNull();
    expect(store.getState().modal.kind).toBe("curse-alert");

    store.dispatch(action.openModal({ kind: "first-monster", charId: c.id, curseConfirmed: true }));
    store.dispatch(action.startBattle(c.id, 16));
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
    store.dispatch(action.startBattle(hero.id, 16));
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

  it("показывает плашку эпических способностей строго при epic=true и level>=10, обновляет её и ведёт в RulesScreen", () => {
    setupCharacter("admin");
    const hero = store.getState().characters[0];
    store.dispatch(action.setLevel(hero.id, 10));

    // Обычная партия (epic: false) на 10 уровне — плашки нет
    const { rerender } = render(<CharacterScreen />);
    expect(screen.queryByRole("heading", { name: "Эпические способности" })).toBeNull();

    // Эпическая партия на 9 уровне — плашки нет
    store.dispatch(action.setEpic(true));
    store.dispatch(action.setLevel(hero.id, 9));
    rerender(<CharacterScreen />);
    expect(screen.queryByRole("heading", { name: "Эпические способности" })).toBeNull();

    // Эпическая партия на 10 уровне (Человек) — есть «Приручала»
    store.dispatch(action.setLevel(hero.id, 10));
    rerender(<CharacterScreen />);
    expect(screen.getByRole("heading", { name: "Эпические способности" })).toBeInTheDocument();
    expect(screen.getByText("Приручала")).toBeInTheDocument();

    // Смена на Эльф + Воин -> «Подстрелка» и «Качок»
    fireEvent.change(screen.getByLabelText("Раса"), { target: { value: "Эльф" } });
    fireEvent.change(screen.getByLabelText("Класс"), { target: { value: "Воин" } });
    expect(screen.queryByText("Приручала")).toBeNull();
    expect(screen.getByText("Подстрелка")).toBeInTheDocument();
    expect(screen.getByText("Качок")).toBeInTheDocument();

    // Снижение уровня до 9 скрывает плашку
    fireEvent.click(screen.getByRole("button", { name: "Уменьшить: Уровень" }));
    expect(screen.queryByRole("heading", { name: "Эпические способности" })).toBeNull();

    // Возврат к 10 и клик по плашке «Качок» -> переход в RulesScreen
    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Уровень" }));
    fireEvent.click(screen.getByRole("button", { name: /Качок/ }));
    expect(store.getState().screen).toBe("rules");
    expect(store.getState().rulesQuery).toBe("Качок");
  });

  it("показывает только два пола (Мужской и Женский) и исключает дубликаты в селектах Раса 1/2 и Класс 1/2", () => {
    setupCharacter("admin");
    const hero = store.getState().characters[0];
    store.dispatch(action.setRace(hero.id, "Эльф"));
    store.dispatch(action.setClass(hero.id, "Воин"));
    store.dispatch(action.toggleHalfBlood(hero.id));
    store.dispatch(action.toggleSuperMunchkin(hero.id));
    render(<CharacterScreen />);

    expect(screen.getByRole("button", { name: /Мужской/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Женский/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Не выбран/ })).toBeNull();

    const race2Select = screen.getByLabelText("Раса 2") as HTMLSelectElement;
    const race2Options = Array.from(race2Select.options).map((o) => o.value);
    expect(race2Options).not.toContain("Эльф");

    const race1Select = screen.getByLabelText("Раса 1") as HTMLSelectElement;
    const race1Options = Array.from(race1Select.options).map((o) => o.value);
    expect(race1Options).toContain("Эльф");

    const class2Select = screen.getByLabelText("Класс 2") as HTMLSelectElement;
    const class2Options = Array.from(class2Select.options).map((o) => o.value);
    expect(class2Options).not.toContain("Воин");

    fireEvent.change(race2Select, { target: { value: "Дварф" } });
    expect(Array.from((screen.getByLabelText("Раса 1") as HTMLSelectElement).options).map((o) => o.value)).not.toContain("Дварф");

    fireEvent.change(class2Select, { target: { value: "Маг" } });
    expect(Array.from((screen.getByLabelText("Класс 1") as HTMLSelectElement).options).map((o) => o.value)).not.toContain("Маг");
  });
});
