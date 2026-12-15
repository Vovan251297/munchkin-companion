// @vitest-environment jsdom
// UI-тесты воровства: кнопка на карточках, модалка исходов и статистика.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TableScreen } from "../src/screens/TableScreen";
import { CharacterScreen } from "../src/screens/CharacterScreen";
import { ModalHost } from "../src/screens/ModalHost";
import { StatsScreen } from "../src/screens/StatsScreen";
import { action } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import { store } from "../src/store/store";

function setupParty(role: "admin" | "player" = "admin") {
  localStorage.clear();
  store.replaceState(createInitialState(1_000));
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  store.dispatch(action.startParty());
  store.dispatch(action.setRole(role));
  if (role === "admin") store.dispatch(action.go("admin"));
  else store.dispatch(action.go("player"));
  return store.getState();
}

function ownChar() {
  const state = store.getState();
  return state.characters.find((c) => c.profileId === state.localPlayerId)!;
}

function metric(label: string) {
  return screen.getByText(label).parentElement?.querySelector(".tavern-stats-tile-val")?.textContent;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Кнопка «Воровство» на карточках", () => {
  it("TableScreen показывает кнопку только у Вора (основной класс и второй при Суперманчкине)", () => {
    setupParty("admin");
    const hero = ownChar();
    render(<TableScreen />);

    expect(screen.queryByRole("button", { name: "Воровство" })).toBeNull();

    act(() => store.dispatch(action.setClass(hero.id, "Вор")));
    const button = screen.getByRole("button", { name: "Воровство" });
    fireEvent.click(button);
    expect(store.getState().modal).toEqual({ kind: "theft", charId: hero.id });

    act(() => store.dispatch(action.setClass(hero.id, "Воин")));
    expect(screen.queryByRole("button", { name: "Воровство" })).toBeNull();

    act(() => {
      store.dispatch(action.toggleSuperMunchkin(hero.id));
      store.dispatch(action.setClass2(hero.id, "Вор"));
    });
    expect(screen.getByRole("button", { name: "Воровство" })).toBeInTheDocument();

    act(() => store.dispatch(action.setClass2(hero.id, "Бард")));
    expect(screen.queryByRole("button", { name: "Воровство" })).toBeNull();
  });

  it("CharacterScreen показывает кнопку своей карточки-Вора и карточки-Вора у хоста, скрывает у чужих для игрока", () => {
    const state = setupParty("admin");
    const hostChar = ownChar();
    const other = state.characters.find((c) => c.id !== hostChar.id)!;
    store.dispatch(action.setClass(hostChar.id, "Вор"));
    store.dispatch(action.setClass(other.id, "Вор"));

    store.dispatch(action.openCharacter(other.id));
    store.dispatch(action.go("character"));
    const { rerender } = render(<CharacterScreen />);
    expect(screen.getByRole("button", { name: "Воровство" })).toBeInTheDocument();

    act(() => {
      store.dispatch(action.setClass(other.id, "Воин"));
    });
    expect(screen.queryByRole("button", { name: "Воровство" })).toBeNull();

    // Обычный игрок: своя карточка-Вор доступна, чужая — нет.
    act(() => {
      store.dispatch(action.setRole("player"));
      const me = store.getState().characters.find(
        (c) => c.profileId === store.getState().localPlayerId,
      )!;
      store.dispatch(action.setClass(me.id, "Вор"));
      store.dispatch(action.setClass(other.id, "Вор"));
      store.dispatch(action.openCharacter(me.id));
      store.dispatch(action.go("character"));
    });
    rerender(<CharacterScreen />);
    expect(screen.getByRole("button", { name: "Воровство" })).toBeInTheDocument();

    act(() => {
      store.dispatch(action.openCharacter(other.id));
      store.dispatch(action.go("character"));
    });
    rerender(<CharacterScreen />);
    expect(screen.queryByRole("button", { name: "Воровство" })).toBeNull();
  });
});

describe("Модалка воровства и статистика", () => {
  it("ModalHost показывает «Удачно»/«Провал»/«Отмена» и фиксирует исход", () => {
    setupParty("admin");
    const hero = ownChar();
    store.dispatch(action.setClass(hero.id, "Вор"));
    store.dispatch(action.openModal({ kind: "theft", charId: hero.id }));
    render(<ModalHost />);

    expect(screen.getByRole("heading", { name: "Воровство" })).toBeInTheDocument();
    expect(screen.getByText(/Гимли/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Удачно" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Провал" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отмена" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Удачно" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(ownChar().stolenGood).toBe(1);
    expect(ownChar().level).toBe(hero.level);

    act(() => store.dispatch(action.openModal({ kind: "theft", charId: hero.id })));
    fireEvent.click(screen.getByRole("button", { name: "Провал" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(ownChar().stolenGood).toBe(1);
    expect(ownChar().stolenBad).toBe(1);
    expect(store.getState().events.some((e) => e.label === "Гимли: воровство — провал")).toBe(true);
  });

  it("StatsScreen показывает удачные и провальные кражи в партии и в «За всё время» после finishParty", () => {
    setupParty("admin");
    const hero = ownChar();
    store.dispatch(action.setClass(hero.id, "Вор"));
    store.dispatch(action.recordTheft(hero.id, true));
    store.dispatch(action.recordTheft(hero.id, false));

    store.dispatch(action.setStatsTab("party"));
    store.dispatch(action.go("stats"));
    const { rerender } = render(<StatsScreen />);
    expect(metric("Удачных краж")).toBe("1");
    expect(metric("Неудачных краж")).toBe("1");

    store.dispatch(action.finishParty([hero.id]));
    store.dispatch(action.setStatsTab("all"));
    store.dispatch(action.go("stats"));
    rerender(<StatsScreen />);
    expect(metric("Удачных краж")).toBe("1");
    expect(metric("Неудачных краж")).toBe("1");
    expect(screen.getByText("Прошлые партии (1)")).toBeInTheDocument();
  });
});
