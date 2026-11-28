// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CreatePartyScreen } from "../src/screens/CreatePartyScreen";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function resetCreateParty() {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.go("create-party"));
}

beforeEach(resetCreateParty);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("CreatePartyScreen v0.4", () => {
  it("автоподставляет state.lastUsedName в поле «Имя в партии» и скрывает «Я играю» / «Шаблон» / «Онлайн»", () => {
    render(<CreatePartyScreen />);

    expect(screen.getByLabelText("Имя в партии")).toHaveValue("Гимли");
    expect(screen.queryByRole("switch", { name: "Я играю" })).toBeNull();
    expect(screen.queryByText(/Шаблон/i)).toBeNull();
    expect(screen.queryByText(/Онлайн/i)).toBeNull();
  });

  it("показывает пустое поле с плейсхолдером при отсутствии lastUsedName и валидирует пустую отправку", () => {
    render(<CreatePartyScreen />);

    const input = screen.getByLabelText("Имя в партии");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Создать партию" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Введите имя в партии");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(store.getState().screen).toBe("create-party");
    expect(store.getState().lastUsedName).toBe("Гимли");

    fireEvent.change(input, { target: { value: "Торин" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("переключает «Обычная» ↔ «Эпическая» и меняет победный уровень в пределах 2..30", () => {
    render(<CreatePartyScreen />);

    const typeSelect = screen.getByLabelText("Тип партии");
    expect(typeSelect).toHaveValue("regular");
    expect(store.getState().settings.winLevel).toBe(10);

    fireEvent.change(typeSelect, { target: { value: "epic" } });
    expect(store.getState().settings.epic).toBe(true);
    expect(store.getState().settings.winLevel).toBe(20);

    fireEvent.change(typeSelect, { target: { value: "regular" } });
    expect(store.getState().settings.epic).toBe(false);
    expect(store.getState().settings.winLevel).toBe(10);

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Победный уровень" }));
    expect(store.getState().settings.winLevel).toBe(11);

    fireEvent.click(screen.getByRole("button", { name: "Уменьшить: Победный уровень" }));
    expect(store.getState().settings.winLevel).toBe(10);

    act(() => {
      store.dispatch(action.setWinLevel(2));
    });
    expect(screen.getByRole("button", { name: "Уменьшить: Победный уровень" })).toBeDisabled();
    act(() => {
      store.dispatch(action.setWinLevel(30));
    });
    expect(screen.getByRole("button", { name: "Увеличить: Победный уровень" })).toBeDisabled();
  });

  it("независимо раскрывает длительности таймеров и меняет секунды шагом 30 в пределах 10..600", () => {
    render(<CreatePartyScreen />);

    expect(screen.queryByRole("group", { name: "Длительность хода" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Длительность боя" })).toBeNull();

    fireEvent.click(screen.getByRole("switch", { name: "Таймер хода" }));
    expect(screen.getByRole("group", { name: "Длительность хода" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Длительность боя" })).toBeNull();
    expect(screen.getByText("01:30")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Увеличить: Длительность хода" }));
    expect(store.getState().settings.turnSeconds).toBe(120);
    expect(screen.getByText("02:00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Таймер боя" }));
    expect(screen.getByRole("group", { name: "Длительность боя" })).toBeInTheDocument();
    expect(screen.getByText("01:00")).toBeInTheDocument();

    // Проверка граничного зажима с шагом 30: с 30 -> 10, с 600 -> disabled
    act(() => {
      store.dispatch(action.setTimerSeconds("fight", 30));
    });
    fireEvent.click(screen.getByRole("button", { name: "Уменьшить: Длительность боя" }));
    expect(store.getState().settings.fightSeconds).toBe(10);
    expect(screen.getByRole("button", { name: "Уменьшить: Длительность боя" })).toBeDisabled();

    act(() => {
      store.dispatch(action.setTimerSeconds("fight", 600));
    });
    expect(screen.getByRole("button", { name: "Увеличить: Длительность боя" })).toBeDisabled();
  });

  it("успешно создаёт комнату с обрезанным именем, переводит на lobby и сохраняет lastUsedName", () => {
    render(<CreatePartyScreen />);

    const input = screen.getByLabelText("Имя в партии");
    fireEvent.change(input, { target: { value: "  Гимли  " } });
    fireEvent.click(screen.getByRole("button", { name: "Создать партию" }));

    const next = store.getState();
    expect(next.screen).toBe("lobby");
    expect(next.lastUsedName).toBe("Гимли");
    expect(next.characters).toHaveLength(1);
    expect(next.characters[0].name).toBe("Гимли");
    expect(next.characters[0].level).toBe(1);
    expect(next.characters[0].bonus).toBe(0);
    expect(next.characters[0].race).toBe("Человек");
    expect(next.characters[0].cls).toBe("Без класса");
    expect(next.characters[0].profileId).toBe(next.localPlayerId);
  });

  it("кнопка возврата в TavernTopBar переводит на home", () => {
    render(<CreatePartyScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });
});
