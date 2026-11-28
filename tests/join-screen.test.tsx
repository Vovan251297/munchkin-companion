// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../src/App";
import { JoinScreen } from "../src/screens/JoinScreen";
import { LanProvider } from "../src/net";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function resetJoin(lastUsedName = "Гимли") {
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  store.dispatch(action.createRoom(lastUsedName));
  store.dispatch(action.go("join"));
}

beforeEach(() => resetJoin("Гимли"));

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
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

  it("автозаполняет адрес хоста и код комнаты из query-параметров ?lan=...&room=... и подключается по WS", () => {
    window.history.replaceState(
      {},
      "",
      "/?lan=ws%3A%2F%2F192.168.1.42%3A8787&room=7f3k9",
    );

    const urls: string[] = [];
    class MockWebSocket {
      static OPEN = 1;
      readyState = 0;
      private listeners = new Map<string, Set<(event?: unknown) => void>>();
      constructor(url: string) {
        urls.push(url);
      }
      addEventListener(type: string, fn: (event?: unknown) => void) {
        let set = this.listeners.get(type);
        if (!set) {
          set = new Set();
          this.listeners.set(type, set);
        }
        set.add(fn);
      }
      removeEventListener(type: string, fn: (event?: unknown) => void) {
        this.listeners.get(type)?.delete(fn);
      }
      send() {}
      close() {
        this.readyState = 3;
      }
    }
    vi.stubGlobal("WebSocket", MockWebSocket);

    render(
      <LanProvider>
        <JoinScreen />
      </LanProvider>,
    );

    expect(screen.getByLabelText("Код комнаты")).toHaveValue("7F3K9");
    expect(screen.getByLabelText("Адрес хоста (необязательно для офлайн)")).toHaveValue(
      "ws://192.168.1.42:8787",
    );

    fireEvent.click(screen.getByRole("button", { name: "Подключиться" }));
    expect(urls.length).toBe(1);
    expect(urls[0]).toContain("ws://192.168.1.42:8787");
    expect(urls[0]).toContain("room=7F3K9");
    expect(screen.getByRole("button", { name: "Подключение..." })).toBeDisabled();
  });

  it("автоматически переводит App на экран join с предзаполненными полями при открытии по QR-ссылке", () => {
    store.dispatch(action.go("home"));
    window.history.pushState({}, "", "/?lan=ws://192.168.1.42:8787&room=7F3K9");

    render(<App />);

    expect(store.getState().screen).toBe("join");
    expect(screen.getByRole("heading", { name: "Подключиться" })).toBeInTheDocument();
    expect(screen.getByLabelText("Код комнаты")).toHaveValue("7F3K9");
    expect(screen.getByLabelText("Адрес хоста (необязательно для офлайн)")).toHaveValue(
      "ws://192.168.1.42:8787",
    );
  });
});
