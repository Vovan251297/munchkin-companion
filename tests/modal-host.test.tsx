// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ModalHost } from "../src/screens/ModalHost";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

function setupParty(withBattle = true) {
  localStorage.clear();
  store.dispatch(action.createRoom("Гимли"));
  store.dispatch(action.addParticipant("Лютик"));
  store.dispatch(action.startParty());
  if (withBattle) {
    const hero = store.getState().characters[0];
    store.dispatch(action.startBattle(hero.id, 16));
  }
}

beforeEach(() => setupParty(true));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("ModalHost v0.4", () => {
  it("result: рендерит 4 исхода включая «Монстры скинуты» и завершает бой", () => {
    store.dispatch(action.openModal({ kind: "result" }));
    const { rerender } = render(<ModalHost />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Победа игрока" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Смывка" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Победа монстра" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Монстры скинуты" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Другое завершение/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Победа игрока" }));
    expect(store.getState().battle).toBeNull();

    // Проверка Смывка и Победа монстра
    setupParty(true);
    store.dispatch(action.openModal({ kind: "result" }));
    rerender(<ModalHost />);
    fireEvent.click(screen.getByRole("button", { name: "Смывка" }));
    expect(store.getState().battle).toBeNull();

    setupParty(true);
    store.dispatch(action.openModal({ kind: "result" }));
    rerender(<ModalHost />);
    fireEvent.click(screen.getByRole("button", { name: "Победа монстра" }));
    expect(store.getState().battle).toBeNull();

    setupParty(true);
    store.dispatch(action.openModal({ kind: "result" }));
    rerender(<ModalHost />);
    fireEvent.click(screen.getByRole("button", { name: "Монстры скинуты" }));
    expect(store.getState().battle).toBeNull();
  });

  it("curse-alert: блокирующая — не закрывается фоном и Escape, закрывается только по подтверждению", () => {
    setupParty(false);
    const hero = store.getState().characters[0];
    store.dispatch(action.toggleCurse(hero.id));
    store.dispatch(action.startBattle(hero.id, 16));

    const { container } = render(<ModalHost />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Проклятие в бою!")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Закрыть" })).toBeNull();

    fireEvent.click(container.querySelector(".tavern-modal-backdrop")!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Понял, учту в бою" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("monster: добавляет монстра с заданной силой и закрывает модалку", () => {
    store.dispatch(action.openModal({ kind: "monster", editId: null }));
    render(<ModalHost />);

    fireEvent.change(screen.getByLabelText("Точная сила монстра"), { target: { value: "14" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));

    expect(store.getState().battle?.monsters).toHaveLength(2);
    expect(store.getState().battle?.monsters[1].power).toBe(14);
    expect(store.getState().modal.kind).toBe("none");
  });

  it("first-monster: спрашивает силу, отмена не создаёт бой, подтверждение создаёт бой с введённой силой", async () => {
    setupParty(false);
    const hero = store.getState().characters[0];
    store.dispatch(action.startBattle(hero.id));
    render(<ModalHost />);

    expect(screen.getByRole("heading", { name: "Первый монстр" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    expect(store.getState().battle).toBeNull();

    store.dispatch(action.startBattle(hero.id));
    fireEvent.change(await screen.findByLabelText("Точная сила первого монстра"), {
      target: { value: "7" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Начать бой" }));

    expect(store.getState().battle?.monsters).toHaveLength(1);
    expect(store.getState().battle?.monsters[0].power).toBe(7);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("проклятый герой: curse-alert показывается до запроса первого монстра", () => {
    setupParty(false);
    const hero = store.getState().characters[0];
    store.dispatch(action.toggleCurse(hero.id));
    store.dispatch(action.startBattle(hero.id));
    render(<ModalHost />);

    expect(screen.getByText("Проклятие в бою!")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Первый монстр" })).toBeNull();
    expect(store.getState().battle).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Понял, учту в бою" }));
    expect(screen.getByRole("heading", { name: "Первый монстр" })).toBeInTheDocument();
    expect(store.getState().battle).toBeNull();
  });

  it("helper: выбор помощника добавляет его в бой, а проклятый помощник поднимает curse-alert", () => {
    const helper = store.getState().characters[1];
    store.dispatch(action.toggleCurse(helper.id));
    store.dispatch(action.openModal({ kind: "helper" }));
    render(<ModalHost />);

    expect(screen.getByText("Проклят")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Лютик/ }));

    expect(store.getState().battle?.helperId).toBe(helper.id);
    expect(screen.getByText("Проклятие в бою!")).toBeInTheDocument();
  });

  it("new-participant: валидирует пустое имя и добавляет участника", () => {
    setupParty(false);
    store.dispatch(action.openModal({ kind: "new-participant" }));
    render(<ModalHost />);

    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Введите имя участника");

    fireEvent.change(screen.getByLabelText("Имя участника"), { target: { value: "Геральт" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));

    expect(store.getState().characters.some((c) => c.name === "Геральт")).toBe(true);
    expect(store.getState().modal.kind).toBe("none");
  });

  it("finish-party: при triggeredByWinLevel показывает подсказку, даёт выбрать несколько победителей и открывает party-finished", () => {
    setupParty(false);
    const [c1, c2] = store.getState().characters;
    store.dispatch(
      action.openModal({
        kind: "finish-party",
        suggestedWinnerIds: [c1.id],
        triggeredByWinLevel: true,
      }),
    );
    render(<ModalHost />);

    expect(screen.getByRole("heading", { name: "Победный уровень достигнут" })).toBeInTheDocument();

    // Снятие единственного победителя показывает валидацию
    fireEvent.click(screen.getByLabelText(`Победитель: ${c1.name}`));
    fireEvent.click(screen.getByRole("button", { name: "Зафиксировать победу" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Выберите хотя бы одного победителя");

    // Совместная победа двух игроков
    fireEvent.click(screen.getByLabelText(`Победитель: ${c1.name}`));
    fireEvent.click(screen.getByLabelText(`Победитель: ${c2.name}`));
    fireEvent.click(screen.getByRole("button", { name: "Зафиксировать победу" }));

    expect(store.getState().modal.kind).toBe("party-finished");
    expect(screen.getByRole("heading", { name: "Партия завершена" })).toBeInTheDocument();
    expect(screen.getByText(`${c1.name}, ${c2.name}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "История партий" }));
    expect(store.getState().screen).toBe("stats");
    expect(store.getState().modal.kind).toBe("none");
  });
});
