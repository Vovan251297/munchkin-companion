// Локальные цветовые темы: реестр, хранение на устройстве и React-хук.
// Слой не зависит от LAN, домена партии и её стора: выбор темы остаётся
// на устройстве и не попадает в снимки хоста.
import { useSyncExternalStore } from "react";

export type ThemeId = "tavern" | "dungeon" | "emerald" | "arcane";

export type ThemeMeta = {
  id: ThemeId;
  name: string;
  subtitle: string;
  mode: "light" | "dark";
  swatches: {
    bg: string;
    surface: string;
    accent: string;
    gold: string;
  };
};

export const DEFAULT_THEME_ID: ThemeId = "tavern";
export const THEME_STORAGE_KEY = "munchkin.theme.v1";

export const THEMES: readonly ThemeMeta[] = [
  {
    id: "tavern",
    name: "Таверна",
    subtitle: "Тёплое дерево и пергамент",
    mode: "light",
    swatches: { bg: "#341D19", surface: "#E5CCAA", accent: "#5E201E", gold: "#DEAD6E" },
  },
  {
    id: "dungeon",
    name: "Подземелье",
    subtitle: "Ночной камень и бирюза",
    mode: "dark",
    swatches: { bg: "#11151C", surface: "#1D2430", accent: "#1B4D5C", gold: "#D6B46C" },
  },
  {
    id: "emerald",
    name: "Изумрудный лес",
    subtitle: "Хвоя, пергамент и изумруд",
    mode: "light",
    swatches: { bg: "#13241B", surface: "#E8E0C5", accent: "#1C543A", gold: "#D9B463" },
  },
  {
    id: "arcane",
    name: "Тайная башня",
    subtitle: "Ночной индиго и аметист",
    mode: "dark",
    swatches: { bg: "#161024", surface: "#251D3A", accent: "#5B2A7A", gold: "#E2BC6B" },
  },
];

const themeIds = new Set<string>(THEMES.map((theme) => theme.id));
const themeById = new Map(THEMES.map((theme) => [theme.id, theme]));
const listeners = new Set<() => void>();

/** Кэш используется useSyncExternalStore: снимок стабилен между уведомлениями. */
let currentTheme: ThemeId = DEFAULT_THEME_ID;

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && themeIds.has(value);
}

export function loadTheme(): ThemeId {
  try {
    const stored = getStorage()?.getItem(THEME_STORAGE_KEY);
    return isThemeId(stored) ? stored : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document === "undefined" || !isThemeId(theme)) return;
  const meta = themeById.get(theme);
  if (!meta) return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = meta.mode;
}

export function saveTheme(theme: ThemeId): void {
  const id = isThemeId(theme) ? theme : DEFAULT_THEME_ID;
  currentTheme = id;
  try {
    getStorage()?.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // Приватный режим и переполнение хранилища не мешают смене темы в сессии.
  }
  applyTheme(id);
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Один сломанный подписчик не должен блокировать остальных.
    }
  }
}

export function initTheme(): ThemeId {
  const id = loadTheme();
  currentTheme = id;
  applyTheme(id);
  return id;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ThemeId {
  return currentTheme;
}

export function useTheme(): {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  themes: readonly ThemeMeta[];
} {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { theme, setTheme: saveTheme, themes: THEMES };
}
