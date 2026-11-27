// @vitest-environment jsdom
// Компонентные тесты для самодостаточных презентационных элементов (без ui.tsx).
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Portrait, StatTile, CursePill } from "../src/components/bits";
import { charDetail } from "../src/screens/shared";
import { makeChar } from "../src/model/state";

describe("презентационные компоненты", () => {
  it("Portrait показывает первую букву имени", () => {
    render(<Portrait name="Гимли" />);
    expect(screen.getByText("Г")).toBeInTheDocument();
  });

  it("Portrait даёт заглушку для пустого имени", () => {
    render(<Portrait name="" />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("StatTile показывает подпись и значение", () => {
    render(<StatTile label="Уровень" value={7} />);
    expect(screen.getByText("Уровень")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("CursePill показывает текст предупреждения", () => {
    render(<CursePill text="Проклятие отмечено" />);
    expect(screen.getByText("Проклятие отмечено")).toBeInTheDocument();
  });

  it("charDetail показывает активные вторые расу и класс", () => {
    const c = makeChar("c1", "Гимли", "p1");
    c.race2 = "Эльф";
    c.cls2 = "Вор";

    // Выключенные флаги не делают второй слот активным.
    expect(charDetail(c)).toBe("Человек · Без класса · Мужской");

    c.halfBlood = true;
    c.superMunchkin = true;
    expect(charDetail(c)).toBe("Человек / Эльф · Без класса / Вор · Мужской");
  });
});
