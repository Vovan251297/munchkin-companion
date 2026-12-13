// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TavernDiceBar, TavernDiceOverlay } from "../src/components/tavern";
import { App } from "../src/App";
import { action } from "../src/model/reducer";
import { applyRoomSnapshot } from "../src/net";
import { store } from "../src/store/store";

describe("TavernDiceOverlay & TavernDiceBar (v0.4)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it("does not render when rollNonce is 0 or value is null", () => {
    const { rerender } = render(<TavernDiceOverlay value={null} rollNonce={1} />);
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();

    rerender(<TavernDiceOverlay value={4} rollNonce={0} />);
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();
  });

  it("rolls for 1s without spoiling result, then lands with Закрыть button and never auto-hides", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();

    render(<TavernDiceOverlay value={5} rollNonce={1} onDismiss={onDismiss} />);

    const overlay = document.querySelector(".tavern-dice-overlay");
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute("data-rolling")).toBe("true");
    expect(screen.getByText("Бросаем...")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Закрыть" })).toBeNull();
    expect(document.querySelectorAll(".tavern-dice-face").length).toBe(6);

    for (let f = 1; f <= 6; f += 1) {
      const faceEl = document.querySelector(`.tavern-dice-face[data-face="${f}"]`);
      expect(faceEl?.querySelectorAll(".tavern-dice-pip--on").length).toBe(f);
    }

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(overlay?.getAttribute("data-rolling")).toBe("false");
    expect(document.querySelector(".tavern-dice-face--target")?.getAttribute("data-face")).toBe("5");
    expect(screen.getByText("Выпало: 5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Закрыть" })).toBeTruthy();

    // После длительной паузы оверлей НЕ исчезает сам
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(document.querySelector(".tavern-dice-overlay")).not.toBeNull();
    expect(onDismiss).not.toHaveBeenCalled();

    // Закрытие кнопкой «Закрыть»
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses on Escape key and restarts on same-value reroll", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { rerender } = render(<TavernDiceOverlay value={3} rollNonce={1} onDismiss={onDismiss} />);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(document.querySelector(".tavern-dice-overlay")).not.toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);

    // Повторный бросок с тем же значением 3 и новым rollNonce
    rerender(<TavernDiceOverlay value={3} rollNonce={2} onDismiss={onDismiss} />);
    const overlay2 = document.querySelector(".tavern-dice-overlay");
    expect(overlay2).not.toBeNull();
    expect(overlay2?.getAttribute("data-roll-nonce")).toBe("2");
    expect(overlay2?.getAttribute("data-rolling")).toBe("true");
  });

  it("renders mini die face with pips in TavernDiceBar FAB when lastRoll is set", () => {
    render(<TavernDiceBar lastRoll={4} onRoll={() => {}} />);

    const fab = screen.getByRole("button", { name: /Бросить d6, последнее значение: 4/ });
    expect(fab.getAttribute("data-dice-value")).toBe("4");
    const mini = document.querySelector(".tavern-dice-mini");
    expect(mini).not.toBeNull();
    expect(mini?.getAttribute("data-face")).toBe("4");
    expect(mini?.querySelectorAll(".tavern-dice-mini-pip--on").length).toBe(4);
  });

  it("increments rollNonce in App without showing duplicate dice toast", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());

    render(<App />);
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();

    let prevValue: number | null = null;
    let nonce = 0;
    let sawSameConsecutive = false;

    for (let i = 0; i < 60; i += 1) {
      act(() => {
        store.dispatch(action.rollDice());
      });
      nonce += 1;
      const curValue = store.getState().diceValue;
      const overlay = document.querySelector(".tavern-dice-overlay");
      expect(overlay?.getAttribute("data-value")).toBe(String(curValue));
      expect(overlay?.getAttribute("data-roll-nonce")).toBe(String(nonce));
      expect(document.querySelector(".tavern-toast")).toBeNull();

      if (prevValue !== null && curValue === prevValue) {
        sawSameConsecutive = true;
        break;
      }
      prevValue = curValue;
    }

    expect(sawSameConsecutive).toBe(true);
  });

  it("локальное закрытие чужого броска не скрывает следующий бросок", () => {
    store.applyUpdater((prev) => ({
      ...prev,
      role: "player",
      screen: "home",
      localPlayerId: "player-a",
      selectedProfileId: "player-a",
      partyStarted: true,
      characters: [],
      events: [],
      diceValue: null,
      diceRoll: null,
      curseAcks: [],
    }));
    render(<App />);
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();

    const snapshot = {
      roomCode: "ROOM1",
      partyStarted: true,
      settings: store.getState().settings,
      characters: [],
      battle: null,
      events: [
        {
          id: "event-dice-1",
          time: 1,
          label: "Бросок d6: 4",
          actor: "Игрок B",
          entity: "player-b",
          kind: "dice",
        },
      ],
      diceValue: 4,
      diceRoll: { id: "roll-1", value: 4, rollerId: "player-b" },
      curseAcks: [],
      timerRunning: false,
      timerLeft: 60,
      revision: 1,
    };
    act(() => {
      store.applyUpdater((prev) => applyRoomSnapshot(prev, snapshot));
    });

    expect(document.querySelector(".tavern-dice-overlay")?.getAttribute("data-value")).toBe("4");
    expect(store.getState().diceRoll?.id).toBe("roll-1");

    // Не бросивший закрывает оверлей только у себя: общий бросок остаётся.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.querySelector(".tavern-dice-overlay")).toBeNull();
    expect(store.getState().diceRoll?.id).toBe("roll-1");
    expect(store.getState().events).toHaveLength(1);

    act(() => {
      store.applyUpdater((prev) =>
        applyRoomSnapshot(prev, {
          ...snapshot,
          events: [
            ...prev.events,
            {
              id: "event-dice-2",
              time: 2,
              label: "Бросок d6: 5",
              actor: "Игрок B",
              entity: "player-b",
              kind: "dice",
            },
          ],
          diceValue: 5,
          diceRoll: { id: "roll-2", value: 5, rollerId: "player-b" },
          revision: 2,
        }),
      );
    });

    const nextOverlay = document.querySelector(".tavern-dice-overlay");
    expect(nextOverlay?.getAttribute("data-value")).toBe("5");
    expect(nextOverlay?.getAttribute("data-roll-nonce")).toBe("2");
  });
});
