// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  TavernShell,
  TavernTopBar,
  TavernButton,
  ParchmentCard,
  TavernSettingRow,
  TavernInput,
  TavernSelect,
  TavernSwitch,
  TavernStepper,
  TavernBottomNav,
  TavernDiceBar,
  PlayIcon,
  UsersIcon,
  SwordsIcon,
} from "../src/components/tavern";

describe("Tavern UI Kit", () => {
  it("TavernShell рендерит контент и корректно выставляет режимы headerVariant", () => {
    const { container, rerender } = render(
      <TavernShell headerVariant="hero">
        <span>Содержимое</span>
      </TavernShell>,
    );

    expect(screen.getByText("Содержимое")).toBeInTheDocument();
    expect(container.querySelector(".tavern-shell")).toHaveAttribute("data-header-variant", "hero");
    expect(container.querySelector(".tavern-shell-header--hero")).toBeInTheDocument();

    rerender(
      <TavernShell headerVariant="compact">
        <span>Компакт</span>
      </TavernShell>,
    );
    expect(container.querySelector(".tavern-shell-header--compact")).toBeInTheDocument();

    rerender(
      <TavernShell headerVariant="none">
        <span>Без шапки</span>
      </TavernShell>,
    );
    expect(container.querySelector(".tavern-shell-header")).not.toBeInTheDocument();
  });

  it("TavernTopBar рендерит заголовок, subtitle и вызывает onBack", () => {
    const onBack = vi.fn();
    render(
      <TavernTopBar
        title="Создать партию"
        subtitle="Общий Wi-Fi или точка доступа хоста"
        onBack={onBack}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Создать партию" })).toBeInTheDocument();
    expect(screen.getByText("Общий Wi-Fi или точка доступа хоста")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("TavernButton рендерит варианты primary/parchment, иконку, disabled и обрабатывает клик", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <TavernButton variant="primary" icon={<PlayIcon />} onClick={onClick}>
        Создать партию
      </TavernButton>,
    );

    const primaryBtn = screen.getByRole("button", { name: "Создать партию" });
    expect(primaryBtn).toHaveClass("tavern-btn--primary", "tavern-btn--with-icon", "tavern-btn--full");
    expect(primaryBtn.querySelector(".tavern-btn-icon svg")).toBeInTheDocument();

    fireEvent.click(primaryBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <TavernButton variant="parchment" disabled onClick={onClick}>
        Недоступно
      </TavernButton>,
    );
    const parchBtn = screen.getByRole("button", { name: "Недоступно" });
    expect(parchBtn).toHaveClass("tavern-btn--parchment");
    expect(parchBtn).toBeDisabled();
    fireEvent.click(parchBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("ParchmentCard рендерит заголовок и содержимое", () => {
    render(
      <ParchmentCard title="Ваше участие">
        <p>Содержимое карточки</p>
      </ParchmentCard>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Ваше участие" })).toBeInTheDocument();
    expect(screen.getByText("Содержимое карточки")).toBeInTheDocument();
  });

  it("TavernInput отображает значение, ошибку и aria-invalid", () => {
    const onChange = vi.fn();
    render(
      <TavernInput
        value="Гимли"
        onChange={onChange}
        error="Введите имя игрока"
        aria-label="Имя в партии"
      />,
    );

    const input = screen.getByLabelText("Имя в партии");
    expect(input).toHaveValue("Гимли");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Введите имя игрока");

    fireEvent.change(input, { target: { value: "Леголас" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("TavernSelect меняет выбранное значение", () => {
    const onChange = vi.fn();
    render(
      <TavernSelect aria-label="Тип партии" value="normal" onChange={onChange}>
        <option value="normal">Обычная</option>
        <option value="epic">Эпическая</option>
      </TavernSelect>,
    );

    const select = screen.getByLabelText("Тип партии");
    expect(select).toHaveValue("normal");

    fireEvent.change(select, { target: { value: "epic" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("TavernSwitch имеет role='switch', aria-checked и вызывает onChange(!checked)", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TavernSettingRow
        label="Таймер хода"
        control={<TavernSwitch checked={false} onChange={onChange} label="Таймер хода" />}
      />,
    );

    const sw = screen.getByRole("switch", { name: "Таймер хода" });
    expect(sw).toHaveAttribute("aria-checked", "false");

    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <TavernSettingRow
        label="Таймер хода"
        control={<TavernSwitch checked={true} onChange={onChange} label="Таймер хода" />}
      />,
    );
    expect(screen.getByRole("switch", { name: "Таймер хода" })).toHaveAttribute("aria-checked", "true");
  });

  it("TavernStepper инкрементирует/декрементирует с step, дизейблится на границах и показывает displayValue", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TavernStepper
        label="Победный уровень"
        value={10}
        displayValue="10 ур."
        min={5}
        max={20}
        step={5}
        onChange={onChange}
      />,
    );

    expect(screen.getByText("10 ур.")).toBeInTheDocument();
    const dec = screen.getByRole("button", { name: "Уменьшить: Победный уровень" });
    const inc = screen.getByRole("button", { name: "Увеличить: Победный уровень" });

    fireEvent.click(dec);
    expect(onChange).toHaveBeenCalledWith(5);

    fireEvent.click(inc);
    expect(onChange).toHaveBeenCalledWith(15);

    rerender(
      <TavernStepper label="Победный уровень" value={5} min={5} max={20} step={5} onChange={onChange} />,
    );
    expect(screen.getByRole("button", { name: "Уменьшить: Победный уровень" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Увеличить: Победный уровень" })).not.toBeDisabled();

    rerender(
      <TavernStepper label="Победный уровень" value={20} min={5} max={20} step={5} onChange={onChange} />,
    );
    expect(screen.getByRole("button", { name: "Увеличить: Победный уровень" })).toBeDisabled();
  });

  it("TavernBottomNav рендерит вкладки, aria-current='page', бейджи и обрабатывает клики", () => {
    const onTable = vi.fn();
    const onBattle = vi.fn();
    render(
      <TavernBottomNav
        items={[
          { id: "table", label: "Стол", icon: <UsersIcon />, active: true, onClick: onTable },
          { id: "battle", label: "Бой", icon: <SwordsIcon />, badge: 2, onClick: onBattle },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Навигация партии" });
    expect(nav).toBeInTheDocument();

    const tableBtn = screen.getByRole("button", { name: "Стол" });
    expect(tableBtn).toHaveAttribute("aria-current", "page");

    const battleBtn = screen.getByRole("button", { name: "Бой" });
    expect(battleBtn).not.toHaveAttribute("aria-current");
    expect(screen.getByText("2")).toBeInTheDocument();

    fireEvent.click(battleBtn);
    expect(onBattle).toHaveBeenCalledTimes(1);
  });

  it("TavernDiceBar рендерит FAB-кнопку броска d6, результат и вызывает onRoll", () => {
    const onRoll = vi.fn();
    const { rerender } = render(<TavernDiceBar onRoll={onRoll} />);

    const btn = screen.getByRole("button", { name: "Бросить d6" });
    fireEvent.click(btn);
    expect(onRoll).toHaveBeenCalledTimes(1);
    expect(btn.getAttribute("data-dice-value")).toBeNull();

    rerender(<TavernDiceBar onRoll={onRoll} lastRoll={5} />);
    const updatedBtn = screen.getByRole("button", { name: /Бросить d6, последнее значение: 5/ });
    expect(updatedBtn.getAttribute("data-dice-value")).toBe("5");
  });
});
