// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { JoinScreen } from "../src/screens/JoinScreen";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function resetJoin(lastUsedName = "Гимли") {
  localStorage.clear();
  store.dispatch(action.createRoom(lastUsedName));
  store.dispatch(action.go("join"));
}

beforeEach(() => resetJoin("Гимли"));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("JoinScreen v0.4", () => {
  it("автоподставляет state.lastUsedName и не содержит списка старых профилей v0.3", () => {
    render(<JoinScreen />);

    expect(screen.getByLabelText("Имя в партии")).toHaveValue("Гимли");
    expect(screen.getByLabelText("Код комнаты")).toHaveValue("");
    expect(screen.queryByLabelText("Ваш персонаж")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("валидирует пустые имя и код комнаты, не меняя экран и не затирая lastUsedName", () => {
    render(<JoinScreen />);

    const nameInput = screen.getByLabelText("Имя в партии");
    const codeInput = screen.getByLabelText("Код комнаты");

    fireEvent.change(nameInput, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Подключиться" }));

    const alerts = screen.getAllByRole("alert");
    expect(alerts.map((el) => el.textContent)).toEqual([
      "Введите имя в партии",
      "Введите код комнаты",
    ]);
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(codeInput).toHaveAttribute("aria-invalid", "true");
    expect(store.getState().screen).toBe("join");
    expect(store.getState().lastUsedName).toBe("Гимли");
  });

  it("автоматически переводит код комнаты в верхний регистр при вводе", () => {
    render(<JoinScreen />);

    const codeInput = screen.getByLabelText("Код комнаты");
    fireEvent.change(codeInput, { target: { value: "ab12c" } });
    expect(codeInput).toHaveValue("AB12C");
  });

  it("успешно подключает игрока, переводит в lobby с role='player' и обновляет lastUsedName", () => {
    render(<JoinScreen />);

    fireEvent.change(screen.getByLabelText("Имя в партии"), { target: { value: "  Лютик  " } });
    fireEvent.change(screen.getByLabelText("Код комнаты"), { target: { value: "ab12c" } });
    fireEvent.click(screen.getByRole("button", { name: "Подключиться" }));

    const next = store.getState();
    expect(next.screen).toBe("lobby");
    expect(next.role).toBe("player");
    expect(next.roomCode).toBe("AB12C");
    expect(next.lastUsedName).toBe("Лютик");

    const joined = next.characters.find((c) => c.profileId === next.localPlayerId);
    expect(joined).toBeDefined();
    expect(joined?.name).toBe("Лютик");
    expect(joined?.level).toBe(1);
    expect(joined?.bonus).toBe(0);
  });

  it("кнопка возврата в TavernTopBar переводит на home", () => {
    render(<JoinScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });
});
