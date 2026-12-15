// React-обвязка LAN: провайдер подменяет dispatch для экранов и публикует useLan().
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Action } from "../model/types";
import { DispatchContext, store } from "../store/store";
import type { RoomClosedReason } from "./protocol";
import { createLanBridge, type LanBridge, type LanState } from "./lanBridge";

export interface LanApi extends LanState {
  startHosting(endpoint: string): void;
  connectToHost(
    endpointOrOptions: string | { endpoint: string; roomCode: string; playerName?: string },
    roomCode?: string,
    playerName?: string,
  ): void;
  disconnectLan(): void;
  /** Запрашивает полный снимок или переподключается, если сокет мёртв. */
  requestSync(): void;
  /** Закрывает LAN-комнату для всех клиентов (удаление партии хостом). */
  closeRoom(reason?: RoomClosedReason): Promise<void>;
}

const LanContext = createContext<LanApi | null>(null);

export function LanProvider({ children }: { children: ReactNode }) {
  const bridgeRef = useRef<LanBridge | null>(null);
  if (!bridgeRef.current) bridgeRef.current = createLanBridge({ store });
  const bridge = bridgeRef.current;

  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);
  const dispatch = useMemo(() => (action: Action) => bridge.dispatch(action), [bridge]);

  const api = useMemo<LanApi>(
    () => ({
      ...state,
      startHosting: (endpoint) => bridge.startHosting(endpoint),
      connectToHost: (endpointOrOptions, roomCode, playerName) => {
        const options =
          typeof endpointOrOptions === "string"
            ? { endpoint: endpointOrOptions, roomCode: roomCode ?? "", playerName }
            : endpointOrOptions;
        bridge.connectToHost(options);
      },
      disconnectLan: () => bridge.disconnectLan(),
      requestSync: () => bridge.requestSync(),
      closeRoom: (reason) => bridge.closeRoom(reason),
    }),
    [bridge, state],
  );

  useEffect(() => () => bridge.stop(), [bridge]);

  return (
    <DispatchContext.Provider value={dispatch}>
      <LanContext.Provider value={api}>{children}</LanContext.Provider>
    </DispatchContext.Provider>
  );
}

/** Состояние подключения и методы запуска хоста / подключения к хосту. */
export function useLan(): LanApi {
  const ctx = useContext(LanContext);
  if (!ctx) throw new Error("useLan требует LanProvider");
  return ctx;
}
