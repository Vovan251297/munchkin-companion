// @vitest-environment jsdom
// Интеграционные тесты экранов на реальном сторе: клики меняют доменное состояние.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CharacterScreen } from "../src/screens/CharacterScreen";
import { BattleScreen } from "../src/screens/BattleScreen";
import { AdminScreen } from "../src/screens/AdminScreen";
import { CreatePartyScreen } from "../src/screens/CreatePartyScreen";
import { LobbyScreen } from "../src/screens/LobbyScreen";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";

/** createRoom выдаёт новые session id, поэтому ищем участника по стабильному профилю. */
function charByProfile(profileId: string) {
  return store.getState().characters.find((c) => c.profileId === profileId)!;
}

function resetGame(): void {
  localStorage.clear();
  store.dispatch(action.createRoom());
  store.dispatch(action.setRole("admin"));
  store.dispatch(action.go("admin"));
}

function battleSide(title: string): HTMLElement {
  return screen.getByRole("heading", { name: title }).closest(".battle-side") as HTMLElement;
}

beforeEach(resetGame);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("CharacterScreen", () => {
  it("Полукровка открывает второй слот расы и очищает его при выключении", () => {
    render(<CharacterScreen />);

    expect(screen.getByRole("switch", { name: "Полукровка" })).not.toBeChecked();
    expect(screen.queryByLabelText("Раса 2")).toBeNull();

    fireEvent.click(screen.getByRole("switch", { name: "Полукровка" }));
    expect(charByProfile("p1").halfBlood).toBe(true);
    expect(screen.getByRole("switch", { name: "Полукровка" })).toBeChecked();

    fireEvent.change(screen.getByLabelText("Раса 2"), { target: { value: "Эльф" } });
    expect(charByProfile("p1").race2).toBe("Эльф");

    fireEvent.click(screen.getByRole("switch", { name: "Полукровка" }));
    expect(charByProfile("p1").halfBlood).toBe(false);
    expect(charByProfile("p1").race2).toBeNull();
    expect(screen.queryByLabelText("Раса 2")).toBeNull();
  });

  it("Суперманчкин открывает второй класс и очищает его при выключении", () => {
    render(<CharacterScreen />);

    fireEvent.click(screen.getByRole("switch", { name: "Суперманчкин" }));
    expect(charByProfile("p1").superMunchkin).toBe(true);

    fireEvent.change(screen.getByLabelText("Класс 2"), { target: { value: "Вор" } });
    expect(charByProfile("p1").cls2).toBe("Вор");

    fireEvent.click(screen.getByRole("switch", { name: "Суперманчкин" }));
    expect(charByProfile("p1").superMunchkin).toBe(false);
    expect(charByProfile("p1").cls2).toBeNull();
    expect(screen.queryByLabelText("Класс 2")).toBeNull();
  });

  it("переключатель «Проклятие» выставляет и снимает единый флаг", () => {
    render(<CharacterScreen />);

    const curse = screen.getByRole("switch", { name: "Проклятие" });
    expect(curse).toBeEnabled();

    fireEvent.click(curse);
    expect(charByProfile("p1").cursed).toBe(true);

    fireEvent.click(screen.getByRole("switch", { name: "Проклятие" }));
    expect(charByProfile("p1").cursed).toBe(false);
  });

  it("обычный игрок видит заблокированное проклятие, но может менять пол, расу и класс", () => {
    const hero = charByProfile("p1");
    store.dispatch(action.setRole("player"));
    store.dispatch(action.openProfile("p1"));
    store.dispatch(action.openCharacter(hero.id));
    store.dispatch(action.go("character"));
    render(<CharacterScreen />);

    const curse = screen.getByRole("switch", { name: "Проклятие" });
    expect(curse).toBeDisabled();
    fireEvent.click(curse);
    expect(charByProfile("p1").cursed).toBe(false);

    fireEvent.change(screen.getByLabelText("Пол"), { target: { value: "Женский" } });
    fireEvent.change(screen.getByLabelText("Раса"), { target: { value: "Дварф" } });
    fireEvent.change(screen.getByLabelText("Класс"), { target: { value: "Воин" } });

    expect(charByProfile("p1").gender).toBe("Женский");
    expect(charByProfile("p1").race).toBe("Дварф");
    expect(charByProfile("p1").cls).toBe("Воин");
  });
});

describe("BattleScreen", () => {
  it("степперы меняют модификаторы боя и пересчитывают разницу сил", () => {
    const hero = charByProfile("p1");
    store.dispatch(action.startBattle(hero.id));

    const started = store.getState().battle!;
    expect(started.heroId).toBe(hero.id);
    expect(charByProfile("p1").level).toBe(1);
    expect(charByProfile("p1").bonus).toBe(0);
    expect(started.monsters[0].power).toBe(16);

    render(<BattleScreen />);

    // Реальная разница: сила героя 1 против монстра 16.
    expect(screen.getByTestId("delta-value")).toHaveTextContent("−15");

    fireEvent.click(within(battleSide("Игроки")).getByLabelText("Увеличить: Бонус"));
    expect(store.getState().battle!.heroBonus).toBe(1);
    expect(screen.getByTestId("delta-value")).toHaveTextContent("−14");

    fireEvent.click(within(battleSide("Игроки")).getByLabelText("Увеличить: Штраф"));
    expect(store.getState().battle!.heroDebuff).toBe(1);
    expect(screen.getByTestId("delta-value")).toHaveTextContent("−15");

    fireEvent.click(screen.getByLabelText("Удалить монстра"));
    expect(store.getState().battle!.monsters).toHaveLength(0);
    expect(screen.getByTestId("delta-value")).toHaveTextContent("+1");
  });

  it("компактная карточка своего персонажа видна обеим ролям и отражает вторые слоты", () => {
    const hero = charByProfile("p1");
    store.dispatch(action.toggleHalfBlood(hero.id));
    store.dispatch(action.setRace2(hero.id, "Эльф"));
    store.dispatch(action.toggleSuperMunchkin(hero.id));
    store.dispatch(action.setClass2(hero.id, "Вор"));
    store.dispatch(action.startBattle(hero.id));

    const view = render(<BattleScreen />);
    expect(screen.getByTestId("own-battle-card")).toHaveTextContent("Человек / Эльф");
    expect(screen.getByTestId("own-battle-card")).toHaveTextContent("Без класса / Вор");

    store.dispatch(action.setRole("player"));
    view.rerender(<BattleScreen />);
    expect(screen.getByTestId("own-battle-card")).toHaveTextContent("Человек / Эльф");
    expect(screen.getByTestId("own-battle-card")).toHaveTextContent("Без класса / Вор");
  });

  it("админ продлевает и завершает таймер боя, игрок видит значение без кнопок", () => {
    const hero = charByProfile("p1");
    store.dispatch(action.toggleTimerSetting("fight"));
    store.dispatch(action.startBattle(hero.id));

    const view = render(<BattleScreen />);
    expect(screen.getByTestId("timer-value")).toHaveTextContent("01:00");

    fireEvent.click(screen.getByLabelText("Продлить таймер на 30 секунд"));
    expect(store.getState().timerLeft).toBe(90);

    fireEvent.click(screen.getByLabelText("Завершить таймер"));
    expect(store.getState().timerLeft).toBe(0);
    expect(store.getState().battle).not.toBeNull();

    store.dispatch(action.setRole("player"));
    view.rerender(<BattleScreen />);
    expect(screen.getByTestId("timer-value")).toHaveTextContent("00:00");
    expect(screen.queryByLabelText("Продлить таймер на 30 секунд")).toBeNull();
    expect(screen.queryByRole("button", { name: "Старт" })).toBeNull();
  });
});

describe("локальный режим без шаблонов", () => {
  it("создание партии не предлагает онлайн/локальный выбор и шаблоны", () => {
    render(<CreatePartyScreen />);

    expect(screen.queryByRole("tablist", { name: "Режим подключения" })).toBeNull();
    expect(screen.queryByText("Онлайн")).toBeNull();
    expect(screen.queryByLabelText("Шаблон настроек")).toBeNull();
    expect(screen.queryByRole("switch", { name: "Я играю" })).toBeNull();

    // Обычные параметры партии v0.4 доступны.
    expect(screen.getByRole("heading", { level: 1, name: "Создать партию" })).toBeInTheDocument();
    expect(screen.getByText("Общий Wi-Fi или точка доступа хоста")).toBeInTheDocument();
    expect(screen.getByLabelText("Имя в партии")).toBeInTheDocument();
    expect(screen.getByLabelText("Тип партии")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Победный уровень" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Таймер хода" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Таймер боя" })).toBeInTheDocument();
  });

  it("лобби показывает локальную сеть без переключателя подключения", () => {
    render(<LobbyScreen />);

    expect(screen.getByText("Локальная сеть")).toBeInTheDocument();
    expect(screen.queryByText("Онлайн")).toBeNull();
    expect(screen.queryByRole("tablist", { name: "Режим подключения" })).toBeNull();
  });
});

describe("AdminScreen", () => {
  it("степпер уровня пишет в стор, не опускается ниже 1 и листает персонажей", () => {
    render(<AdminScreen />);

    expect(charByProfile("p1").level).toBe(1);
    fireEvent.click(screen.getByLabelText("Увеличить: Уровень"));
    expect(charByProfile("p1").level).toBe(2);
    expect(screen.getByLabelText("Точный уровень")).toHaveValue(2);

    fireEvent.click(screen.getByLabelText("Уменьшить: Уровень"));
    expect(charByProfile("p1").level).toBe(1);
    expect(screen.getByLabelText("Уменьшить: Уровень")).toBeDisabled();

    fireEvent.click(screen.getByLabelText("Увеличить: Бонус"));
    expect(charByProfile("p1").bonus).toBe(1);

    fireEvent.click(screen.getByLabelText("Следующий персонаж"));
    expect(store.getState().adminIndex).toBe(1);
    expect(screen.getByText("Лютик")).toBeInTheDocument();
  });
});
