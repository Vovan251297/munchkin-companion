// Связка чистого ядра LAN со стором приложения. Никакого DOM и React здесь нет:
// React-провайдер живёт в lanContext.tsx и только подписывается на этот bridge.
import type { Action, GameState } from "../model/types";
import { action } from "../model/reducer";
import { generatePlayerId } from "../model/state";
import { applyRoomSnapshot, type PlayerIntent, type RoomClosedReason } from "./protocol";
import { createHostSession, type HostCommand, type HostSession } from "./hostSession";
import {
  createClientSession,
  type ClientSession,
  type LanStatus,
} from "./clientSession";
import type { LanClientTransport, LanHostTransport } from "./transport";
import {
  createWebSocketClientTransport,
  createWebSocketRelayHostTransport,
  withRelayQuery,
} from "./wsTransport";
import {
  createNativeLanHostTransport,
  isNativeLanHostAvailable,
  parsePortFromEndpoint,
  type LanServerStartInfo,
} from "./nativeLanTransport";

/** Разрешённые игроку действия уходят хосту, всё остальное — локально. */
export function actionToPlayerIntent(action: Action, state?: GameState): PlayerIntent | null {
  switch (action.type) {
    case "recordTheft": {
      const char = state?.characters.find((c) => c.id === action.charId);
      if (!char) return null;
      return { type: "recordTheft", playerId: char.profileId, success: action.success };
    }
    case "setGender":
      return { type: "setGender", charId: action.charId, gender: action.gender };
    case "setRace":
    case "setRace2":
    case "setClass":
    case "setClass2":
      return { type: action.type, charId: action.charId, value: action.value };
    case "toggleHalfBlood":
    case "toggleSuperMunchkin":
      return { type: action.type, charId: action.charId };
    case "ackCurse":
      return { type: "ackCurse", ackId: action.ackId };
    case "rollDice":
      return { type: "rollDice" };
    case "dismissDice":
      return { type: "dismissDice", rollId: action.rollId };
    default:
      return null;
  }
}

export interface BridgeStore {
  getState(): GameState;
  dispatch(action: Action): void;
  applyUpdater(updater: (prev: GameState) => GameState): void;
  subscribe(listener: () => void): () => void;
}

export interface LanBridgeOptions {
  store: BridgeStore;
  /** Подмена транспорта нужна тестам и Web/dev-режима. */
  hostTransportFactory?: (endpoint: string, roomCode: string) => LanHostTransport;
  clientTransportFactory?: (endpoint: string, roomCode: string) => LanClientTransport;
  /** Явная подмена проверки платформы и фабрики нативного сервера для тестов. */
  isNativeHost?: () => boolean;
  createNativeHostTransport?: (options: {
    port: number;
    onStarted: (info: LanServerStartInfo) => void;
    onError: (message: string) => void;
  }) => LanHostTransport;
  /** Тайминги heartbeat/переподключения клиента (для тестов). */
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  pingIntervalMs?: number;
  pongTimeoutMs?: number;
  reconnectBaseDelayMs?: number;
  reconnectDelayMs?: number;
  reconnectMaxDelayMs?: number;
  autoReconnect?: boolean;
  /** Пауза на flush roomClosed перед остановкой сервера, мс. */
  roomClosedFlushDelayMs?: number;
}

export type LanMode = "offline" | "host" | "client";

export interface LanState {
  mode: LanMode;
  status: LanStatus;
  endpoint: string;
  connectedPeers: number;
  lastError: string | null;
}

export interface LanBridge {
  getSnapshot(): LanState;
  subscribe(listener: () => void): () => void;
  dispatch(action: Action): void;
  startHosting(endpoint?: string): void;
  connectToHost(options: { endpoint: string; roomCode: string; playerName?: string }): void;
  requestSync(): void;
  /** Рассылает roomClosed всем клиентам, ждёт flush и останавливает LAN. */
  closeRoom(reason?: RoomClosedReason): Promise<void>;
  disconnectLan(): void;
  stop(): void;
}

export function createLanBridge(options: LanBridgeOptions): LanBridge {
  const { store } = options;
  const listeners = new Set<() => void>();
  let current: LanState = {
    mode: "offline",
    status: "idle",
    endpoint: "",
    connectedPeers: 0,
    lastError: null,
  };
  let host: HostSession | null = null;
  let client: ClientSession | null = null;
  let unsubscribers: Array<() => void> = [];
  let suppressBroadcast = false;
  let closingRoom = false;
  let hostGeneration = 0;
  const roomClosedFlushDelayMs =
    typeof options.roomClosedFlushDelayMs === "number" &&
    Number.isFinite(options.roomClosedFlushDelayMs) &&
    options.roomClosedFlushDelayMs >= 0
      ? options.roomClosedFlushDelayMs
      : 120;

  const update = (patch: Partial<LanState>): void => {
    current = { ...current, ...patch };
    listeners.forEach((listener) => listener());
  };

  const teardown = (): void => {
    hostGeneration += 1;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    unsubscribers = [];
    closingRoom = false;
    client?.stop();
    host?.stop();
    client = null;
    host = null;
    suppressBroadcast = false;
  };

  const closeRoom = async (reason: RoomClosedReason = "party-deleted"): Promise<void> => {
    const generation = hostGeneration;
    const closingHost = host;
    if (closingHost && current.mode === "host") {
      closingRoom = true;
      closingHost.closeRoom(reason);
      if (roomClosedFlushDelayMs > 0) {
        // Даём TCP-фрейму roomClosed уйти до остановки сервера и сокетов.
        await new Promise<void>((resolve) => {
          setTimeout(resolve, roomClosedFlushDelayMs);
        });
      }
    }
    if (hostGeneration !== generation) return;
    teardown();
    update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
  };

  const handleClientRoomClosed = (
    reason: RoomClosedReason,
    payload?: { winnerIds: string[]; winnerNames: string[] },
  ): void => {
    if (reason === "party-deleted") {
      // Комнату удалил хост: автопереподключение уже остановлено сессией.
      teardown();
      update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
      store.dispatch(action.deleteParty());
      store.dispatch(action.toast("Хост удалил партию"));
      return;
    }
    if (reason === "party-finished") {
      // Хост завершил партию: сохраняем её локально и показываем итог.
      teardown();
      update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
      store.dispatch(
        action.finishParty(payload?.winnerIds ?? [], {
          winnerNames: payload?.winnerNames ?? [],
          confirmedByHost: true,
        }),
      );
      return;
    }
  };

  const startHosting = (endpoint?: string): void => {
    teardown();
    closingRoom = false;
    const generation = hostGeneration;
    const requestedEndpoint = endpoint ?? "";
    update({
      mode: "host",
      status: "connecting",
      endpoint: requestedEndpoint,
      connectedPeers: 0,
      lastError: null,
    });

    const roomCode = store.getState().roomCode;
    const useNativeHost = options.isNativeHost ? options.isNativeHost() : isNativeLanHostAvailable();
    const transport = useNativeHost
      ? (options.createNativeHostTransport ?? createNativeLanHostTransport)({
          port: parsePortFromEndpoint(requestedEndpoint),
          onStarted: (info) => {
            if (generation !== hostGeneration) return;
            update({ endpoint: info.endpoint || requestedEndpoint, status: "connected" });
          },
          onError: (message) => {
            if (generation !== hostGeneration) return;
            update(
              current.status === "connecting"
                ? { status: "error", lastError: message }
                : { lastError: message },
            );
          },
        })
      : options.hostTransportFactory
        ? options.hostTransportFactory(requestedEndpoint, roomCode)
        : createWebSocketRelayHostTransport(requestedEndpoint, roomCode);
    const peers = new Set<string>();

    host = createHostSession({
      transport,
      getState: store.getState,
      dispatch: (command: HostCommand) => {
        // HostSession сам рассылает welcome/snapshot: локальный listener его не дублирует.
        suppressBroadcast = true;
        try {
          if (typeof command === "function") store.applyUpdater(command);
          else store.dispatch(command);
        } finally {
          suppressBroadcast = false;
        }
      },
    });

    unsubscribers.push(
      store.subscribe(() => {
        if (suppressBroadcast || closingRoom) return;
        const nextState = store.getState();
        if (!nextState.roomCode && nextState.characters.length === 0) {
          // Партию удалили в обход SettingsScreen — всё равно закрываем комнату.
          void closeRoom("party-deleted");
          return;
        }
        host?.broadcastState();
      }),
      transport.onPeerConnect((peerId) => {
        peers.add(peerId);
        update({ connectedPeers: peers.size });
      }),
      transport.onPeerDisconnect((peerId) => {
        peers.delete(peerId);
        update({ connectedPeers: peers.size });
      }),
    );

    if ("onOpen" in transport && typeof transport.onOpen === "function") {
      unsubscribers.push(transport.onOpen(() => update({ status: "connected" })));
    } else {
      update({ status: "connected" });
    }
  };

  const connectToHost = (input: { endpoint: string; roomCode: string; playerName?: string }): void => {
    teardown();
    closingRoom = false;
    const { endpoint, roomCode, playerName } = input;
    update({ mode: "client", status: "connecting", endpoint, connectedPeers: 0, lastError: null });

    // localPlayerId переживает «Удалить партию», но на случай старого
    // сохранения с пустым id генерируем новый, иначе хост создаст персонажа
    // с profileId "" и не пустит его к правкам.
    const playerId = store.getState().localPlayerId.trim() || generatePlayerId();
    store.applyUpdater((prev) => ({
      ...prev,
      localPlayerId: playerId,
      role: "player",
      selectedProfileId: playerId,
      lastUsedName: playerName ?? prev.lastUsedName,
      screen: "lobby",
    }));

    const transport = options.clientTransportFactory
      ? options.clientTransportFactory(endpoint, roomCode)
      : createWebSocketClientTransport(withRelayQuery(endpoint, "client", roomCode));

    client = createClientSession({
      transport,
      roomCode,
      playerId,
      playerName: playerName ?? store.getState().lastUsedName,
      onSnapshot: (snapshot) => {
        store.applyUpdater((prev) => applyRoomSnapshot(prev, snapshot));
      },
      onError: (code, message) => {
        update({ lastError: `${code}: ${message}` });
      },
      onStatusChange: (status) => update({ status }),
      onRoomClosed: (reason, payload) => handleClientRoomClosed(reason, payload),
      heartbeatIntervalMs: options.heartbeatIntervalMs,
      heartbeatTimeoutMs: options.heartbeatTimeoutMs,
      pingIntervalMs: options.pingIntervalMs,
      pongTimeoutMs: options.pongTimeoutMs,
      reconnectBaseDelayMs: options.reconnectBaseDelayMs,
      reconnectDelayMs: options.reconnectDelayMs,
      reconnectMaxDelayMs: options.reconnectMaxDelayMs,
      autoReconnect: options.autoReconnect,
    });
    client.connect();
  };

  return {
    getSnapshot: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch: (actionArg) => {
      const actionType = (actionArg as { type: string }).type;
      if (actionType === "delete-party") {
        if (current.mode === "client") {
          // Клиент удаляет партию только у себя; комнату хоста не трогаем.
          teardown();
          update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
          store.dispatch(actionArg);
          return;
        }
        if (current.mode === "host" && host) {
          void closeRoom("party-deleted").then(() => store.dispatch(actionArg));
          return;
        }
      }
      if (actionType === "finishParty") {
        if (current.mode === "host" && host) {
          const winnerIds = Array.isArray((actionArg as { winnerIds?: unknown }).winnerIds)
            ? ((actionArg as { winnerIds: unknown[] }).winnerIds.filter((id): id is string => typeof id === "string"))
            : [];
          const state = store.getState();
          const validWinnerIds = winnerIds.filter((id) => state.characters.some((c) => c.id === id));
          if (validWinnerIds.length === 0) {
            store.dispatch(actionArg);
            return;
          }
          const winnerNames = validWinnerIds
            .map((id) => state.characters.find((c) => c.id === id)?.name)
            .filter((name): name is string => typeof name === "string" && name.length > 0);
          void (async () => {
            const closingHost = host;
            closingRoom = true;
            closingHost?.closeRoom("party-finished", { winnerIds: validWinnerIds, winnerNames });
            if (roomClosedFlushDelayMs > 0) {
              await new Promise<void>((resolve) => setTimeout(resolve, roomClosedFlushDelayMs));
            }
            teardown();
            update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
            store.dispatch({ ...(actionArg as object), winnerIds: validWinnerIds, winnerNames } as Action);
          })();
          return;
        }
        // Обычный клиент не завершает партию сам; подтверждённое завершение приходит через roomClosed.
        if (current.mode === "client") return;
      }
      if (current.mode !== "client" || current.status !== "connected") {
        store.dispatch(actionArg);
        return;
      }
      const intent = actionToPlayerIntent(actionArg, store.getState());
      if (!intent) {
        store.dispatch(actionArg);
        return;
      }
      client?.sendIntent(intent);
    },
    startHosting,
    connectToHost,
    requestSync: () => {
      if (current.mode === "client") client?.requestSync();
    },
    closeRoom,
    disconnectLan: () => {
      teardown();
      update({
        mode: "offline",
        status: "idle",
        connectedPeers: 0,
        lastError: null,
      });
    },
    stop: () => {
      teardown();
      update({ mode: "offline", status: "idle", connectedPeers: 0, lastError: null });
    },
  };
}
