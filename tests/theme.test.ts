// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import {
  DEFAULT_THEME_ID,
  THEMES,
  THEME_STORAGE_KEY,
  applyTheme,
  initTheme,
  isThemeId,
  loadTheme,
  saveTheme,
  useTheme,
} from "../src/theme";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.colorScheme = "";
  // Сбрасывает внутренний кэш модуля после прошлого теста.
  initTheme();
});

afterEach(() => {
  cleanup();
});

describe("реестр и загрузка тем", () => {
  it("описывает четыре темы в заданном порядке с палитрами для превью", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(["tavern", "dungeon", "emerald", "arcane"]);
    expect(THEMES.map((theme) => theme.name)).toEqual([
      "Таверна",
      "Подземелье",
      "Изумрудный лес",
      "Тайная башня",
    ]);
    expect(THEMES[0].swatches).toEqual({
      bg: "#341D19",
      surface: "#E5CCAA",
      accent: "#5E201E",
      gold: "#DEAD6E",
    });
    expect(THEMES.map((theme) => theme.mode)).toEqual(["light", "dark", "light", "dark"]);
    expect(isThemeId("arcane")).toBe(true);
    expect(isThemeId("dark-guild")).toBe(false);
  });

  it("возвращает tavern по умолчанию, при пустом и битом значении в localStorage", () => {
    expect(loadTheme()).toBe(DEFAULT_THEME_ID);
    window.localStorage.setItem(THEME_STORAGE_KEY, "");
    expect(loadTheme()).toBe("tavern");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark-guild");
    expect(loadTheme()).toBe("tavern");
  });
});

describe("хранение и применение", () => {
  it("saveTheme записывает тему и выставляет data-theme и colorScheme", () => {
    saveTheme("dungeon");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dungeon");
    expect(document.documentElement.dataset.theme).toBe("dungeon");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("initTheme восстанавливает сохранённую тему до рендера экранов", () => {
    for (const id of ["emerald", "arcane"] as const) {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
      expect(initTheme()).toBe(id);
      expect(document.documentElement.dataset.theme).toBe(id);
      expect(document.documentElement.style.colorScheme).toBe(
        THEMES.find((theme) => theme.id === id)!.mode,
      );
    }
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applyTheme не меняет атрибуты при неизвестном идентификаторе", () => {
    applyTheme("dungeon");
    applyTheme("dark-guild" as never);
    expect(document.documentElement.dataset.theme).toBe("dungeon");
  });
});

describe("useTheme", () => {
  it("реактивно обновляет значение и синхронизирует два независимых компонента", () => {
    const first = renderHook(() => useTheme());
    const second = renderHook(() => useTheme());

    expect(first.result.current.theme).toBe("tavern");
    expect(second.result.current.theme).toBe("tavern");
    expect(first.result.current.themes).toBe(THEMES);

    act(() => {
      first.result.current.setTheme("arcane");
    });
    expect(first.result.current.theme).toBe("arcane");
    expect(second.result.current.theme).toBe("arcane");
    expect(document.documentElement.dataset.theme).toBe("arcane");

    act(() => {
      second.result.current.setTheme("emerald");
    });
    expect(first.result.current.theme).toBe("emerald");
    expect(second.result.current.theme).toBe("emerald");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("emerald");
  });

  it("не падает при ошибке localStorage.setItem и всё равно применяет тему", () => {
    const hook = renderHook(() => useTheme());
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded", "QuotaExceededError");
    });

    expect(() => {
      act(() => {
        hook.result.current.setTheme("dungeon");
      });
    }).not.toThrow();
    expect(hook.result.current.theme).toBe("dungeon");
    expect(document.documentElement.dataset.theme).toBe("dungeon");
    expect(document.documentElement.style.colorScheme).toBe("dark");

    setItem.mockRestore();
  });
});
