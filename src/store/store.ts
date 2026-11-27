// Лёгкий внешний стор поверх чистого редьюсера. Никаких зависимостей, кроме React.
import { useSyncExternalStore } from "react";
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

  dispatch = (action: Action): void => {
    const next = reduce(this.state, action);
    if (next !== this.state) {
      this.state = next;
      persistState(next);
      this.listeners.forEach((l) => l());
    }
  };
}

export const store = new Store();

/** Текущее состояние игры (подписка на изменения). */
export function useGame(): GameState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** Диспетчер действий. */
export function useDispatch(): (action: Action) => void {
  return store.dispatch;
}
