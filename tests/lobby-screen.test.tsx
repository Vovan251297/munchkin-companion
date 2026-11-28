// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LobbyScreen } from "../src/screens/LobbyScreen";
import { LanProvider } from "../src/net";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupLobby(role: "admin" | "player" = "admin") {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  if (role === "player") {
    store.dispatch(action.setRole("player"));
  }
  store.dispatch(action.go("lobby"));
}

beforeEach(() => setupLobby("admin"));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("LobbyScreen v0.4", () => {
  it("показывает код комнаты, параметры партии, таймеры и список участников с бейджами Хост и Вы", () => {
    store.dispatch(action.toggleTimerSetting("turn"));
    render(<LobbyScreen />);

    const state = store.getState();
    expect(screen.getByText(state.roomCode)).toBeInTheDocument();
    expect(screen.getByText("Локальная сеть")).toBeInTheDocument();
    expect(screen.getByText(/Обычная · до 10 ур\. · Ход 01:30/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Участники (2)" })).toBeInTheDocument();
    expect(screen.getByText("Гимли")).toBeInTheDocument();
    expect(screen.getByText("Лютик")).toBeInTheDocument();
    expect(screen.getByText("Хост")).toBeInTheDocument();
    expect(screen.getByText("Вы")).toBeInTheDocument();
  });

  it("кнопка копирования вызывает navigator.clipboard.writeText и показывает «Скопировано»", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<LobbyScreen />);
    const code = store.getState().roomCode;

    fireEvent.click(screen.getByRole("button", { name: "Скопировать код комнаты" }));
    expect(writeText).toHaveBeenCalledWith(code);
    expect(screen.getByText("Скопировано")).toBeInTheDocument();
  });

  it("для хоста доступны «+ Добавить участника» и «Начать партию»", () => {
    render(<LobbyScreen />);

    fireEvent.click(screen.getByRole("button", { name: "+ Добавить участника" }));
    expect(store.getState().modal).toEqual({ kind: "new-participant" });

    fireEvent.click(screen.getByRole("button", { name: "Начать партию" }));
    expect(store.getState().partyStarted).toBe(true);
    expect(store.getState().screen).toBe("admin");
  });

  it("для обычного игрока до старта скрыты кнопки хоста и показан статус ожидания", () => {
    setupLobby("player");
    render(<LobbyScreen />);

    expect(screen.queryByRole("button", { name: "+ Добавить участника" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Начать партию" })).toBeNull();
    expect(screen.getByText("Ожидаем, пока хост начнёт партию")).toBeInTheDocument();
  });

  it("кнопка возврата в TavernTopBar переводит на home", () => {
    render(<LobbyScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().screen).toBe("home");
  });

  it("позволяет хосту открыть комнату по LAN, показывает SVG QR-код и отключает LAN", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    class MockWebSocket {
      static OPEN = 1;
      readyState = 1;
      private listeners = new Map<string, Set<(event?: unknown) => void>>();
      constructor(public url: string) {
        queueMicrotask(() => this.emit("open"));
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
      private emit(type: string, event?: unknown) {
        this.listeners.get(type)?.forEach((fn) => fn(event));
      }
      send() {}
      close() {
        this.readyState = 3;
        this.emit("close", { code: 1000, reason: "" });
      }
    }
    vi.stubGlobal("WebSocket", MockWebSocket);

    render(
      <LanProvider>
        <LobbyScreen />
      </LanProvider>,
    );

    const endpointInput = screen.getByLabelText("Адрес сервера LAN");
    fireEvent.change(endpointInput, { target: { value: "192.168.1.42:8787" } });
    fireEvent.click(screen.getByRole("button", { name: "Открыть комнату по LAN" }));

    expect(screen.getByRole("img", { name: "QR-код комнаты" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Скопировать ссылку" }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("lan=ws%3A%2F%2F192.168.1.42%3A8787&room="),
    );
    expect(screen.getByText("Ссылка скопирована")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Отключить LAN" }));
    expect(screen.getByRole("button", { name: "Открыть комнату по LAN" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
