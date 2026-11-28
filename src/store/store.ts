// Лёгкий внешний стор поверх чистого редьюсера. Никаких зависимостей, кроме React.
import { createContext, useContext, useSyncExternalStore } from "react";
import type { Action, GameState } from "../model/types";
import { reduce } from "../model/reducer";
import { loadInitialState, persistState } from "../model/state";

class Store {
  private state: GameState;
  private listeners = new Set<() => void>();

  constructor() {
    this.state = loadInitialState();
  }

  getState = (): GameState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private commit(next: GameState): void {
    if (next === this.state) return;
    this.state = next;
    persistState(next);
    this.listeners.forEach((l) => l());
  }

  dispatch = (action: Action): void => {
    this.commit(reduce(this.state, action));
  };

  /** Чистое обновление состояния для LAN-хоста и входящих снимков клиента. */
  applyUpdater = (updater: (prev: GameState) => GameState): void => {
    this.commit(updater(this.state));
  };

  replaceState = (next: GameState): void => {
    this.commit(next);
  };
}

export const store = new Store();

/** Текущее состояние игры (подписка на изменения). */
export function useGame(): GameState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/**
 * Стандартный диспетчер. Провайдер LAN подменяет значение контекста, чтобы
 * действия игрока уходили хосту, а локальная навигация оставалась на устройстве.
 */
export const DispatchContext = createContext<(action: Action) => void>(store.dispatch);

/** Диспетчер действий. */
export function useDispatch(): (action: Action) => void {
  return useContext(DispatchContext);
}
