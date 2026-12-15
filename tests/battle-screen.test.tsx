// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { BattleScreen } from "../src/screens/BattleScreen";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";
import * as net from "../src/net";

function setupBattle(role: "admin" | "player" = "admin", start = true, extra: string[] = []) {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  for (const name of extra) store.dispatch(action.addParticipant(name));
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
  vi.restoreAllMocks();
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

describe("BattleScreen: игроки за столом", () => {
  it("показывает карточки всех игроков с силой, уровнем, характеристиками и маркерами", () => {
    setupBattle("admin", true, ["Каспар", "Мелисента"]);
    const helper = store.getState().characters[1];
    store.dispatch(action.addHelper(helper.id));
    render(<BattleScreen />);

    const roster = screen.getByTestId("battle-table-roster");
    expect(within(roster).getAllByRole("button")).toHaveLength(4);

    const hero = store.getState().characters[0];
    const heroCard = roster.querySelector('[data-battle-role="hero"]') as HTMLElement;
    const helperCard = roster.querySelector('[data-battle-role="helper"]') as HTMLElement;

    expect(heroCard).toHaveTextContent(hero.name);
    expect(heroCard).toHaveTextContent("Герой");
    expect(heroCard).toHaveTextContent("Вы");
    expect(within(heroCard).getByLabelText(`Уровень ${hero.level}`)).toHaveTextContent(
      String(hero.level),
    );
    expect(within(heroCard).getByLabelText(`Сила ${hero.level + hero.bonus}`)).toHaveTextContent(
      String(hero.level + hero.bonus),
    );
    expect(heroCard).toHaveTextContent("Бон. +0");
    expect(helperCard).toHaveTextContent(helper.name);
    expect(helperCard).toHaveTextContent("Помощник");

    expect(within(heroCard).getByRole("img", { name: "Проклят" })).toBeInTheDocument();
    expect(within(heroCard).getByRole("img", { name: "Хост" })).toBeInTheDocument();

    for (const c of store.getState().characters) {
      expect(within(roster).getByText(c.name)).toBeInTheDocument();
    }
  });

  it("клик по карточке игрока открывает его CharacterScreen", () => {
    setupBattle("admin", true, ["Каспар"]);
    render(<BattleScreen />);

    const roster = screen.getByTestId("battle-table-roster");
    const target = store.getState().characters[2];
    fireEvent.click(within(roster).getByText(target.name));

    expect(store.getState().screen).toBe("character");
    expect(store.getState().activeCharacterId).toBe(target.id);
  });

  it("держит ровный список при 2, 4 и 6 игроках за столом", () => {
    const variants: Array<[number, string[]]> = [
      [2, []],
      [4, ["Каспар", "Мелисента"]],
      [6, ["Каспар", "Мелисента", "Бруно", "Тилла"]],
    ];
    for (const [count, extra] of variants) {
      setupBattle("admin", true, extra);
      const view = render(<BattleScreen />);
      expect(within(screen.getByTestId("battle-table-roster")).getAllByRole("button")).toHaveLength(
        count,
      );
      view.unmount();
    }
  });
});

describe("BattleScreen: индикатор LAN-связи", () => {
  function mockLan(overrides: Partial<ReturnType<typeof net.useSafeLan>>) {
    return {
      mode: "client" as const,
      status: "connected" as const,
      endpoint: "ws://192.168.1.2:8080",
      roomCode: "ABC12",
      clientCount: 1,
      lastError: null,
      startHosting: vi.fn(),
      connectToHost: vi.fn(),
      disconnectLan: vi.fn(),
      requestSync: vi.fn(),
      closeRoom: vi.fn(),
      ...overrides,
    };
  }

  it("при reconnecting у клиента показывает баннер и вызывает requestSync() по кнопке «Обновить»", () => {
    const requestSync = vi.fn();
    vi.spyOn(net, "useSafeLan").mockReturnValue(
      mockLan({ mode: "client", status: "reconnecting", requestSync }),
    );

    setupBattle("player", true);
    render(<BattleScreen />);

    const banner = screen.getByTestId("lan-status-banner");
    expect(banner).toHaveTextContent("Переподключение к хосту…");

    fireEvent.click(within(banner).getByRole("button", { name: "Обновить" }));
    expect(requestSync).toHaveBeenCalledTimes(1);
  });

  it("при disconnected у клиента показывает сообщение о потере связи и кнопку «Обновить»", () => {
    const requestSync = vi.fn();
    vi.spyOn(net, "useSafeLan").mockReturnValue(
      mockLan({ mode: "client", status: "disconnected", endpoint: "", clientCount: 0, requestSync }),
    );

    setupBattle("player", true);
    render(<BattleScreen />);

    const banner = screen.getByTestId("lan-status-banner");
    expect(banner).toHaveTextContent("Связь с хостом потеряна");
    fireEvent.click(within(banner).getByRole("button", { name: "Обновить" }));
    expect(requestSync).toHaveBeenCalledTimes(1);
  });

  it("при стабильном подключении (connected) не показывает баннер LAN-связи", () => {
    vi.spyOn(net, "useSafeLan").mockReturnValue(mockLan({ mode: "client", status: "connected" }));

    setupBattle("player", true);
    render(<BattleScreen />);

    expect(screen.queryByTestId("lan-status-banner")).toBeNull();
  });
});
