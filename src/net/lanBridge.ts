// Связка чистого ядра LAN со стором приложения. Никакого DOM и React здесь нет:
// React-провайдер живёт в lanContext.tsx и только подписывается на этот bridge.
import type { Action, GameState } from "../model/types";
import { generatePlayerId } from "../model/state";
import { applyRoomSnapshot, type PlayerIntent } from "./protocol";
import { createHostSession, type HostCommand, type HostSession } from "./hostSession";
import { createClientSession, type ClientSession } from "./clientSession";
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
export function actionToPlayerIntent(action: Action): PlayerIntent | null {
  switch (action.type) {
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
}

export type LanMode = "offline" | "host" | "client";

export interface LanState {
  mode: LanMode;
  status: "idle" | "connecting" | "connected" | "disconnected" | "error";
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
  let hostGeneration = 0;

  const update = (patch: Partial<LanState>): void => {
    current = { ...current, ...patch };
    listeners.forEach((listener) => listener());
  };

  const teardown = (): void => {
    hostGeneration += 1;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    unsubscribers = [];
    client?.stop();
    host?.stop();
    client = null;
    host = null;
    suppressBroadcast = false;
  };

  const startHosting = (endpoint?: string): void => {
    teardown();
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
        if (suppressBroadcast) return;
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
    const { endpoint, roomCode, playerName } = input;
    update({ mode: "client", status: "connecting", endpoint, connectedPeers: 0, lastError: null });

    // После «Удалить партию» localPlayerId пуст. Если отправить пустой id,
    // хост создаст персонажа с profileId "" и не пустит его к правкам.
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
    dispatch: (action) => {
      if (current.mode !== "client" || current.status !== "connected") {
        store.dispatch(action);
        return;
      }
      const intent = actionToPlayerIntent(action);
      if (!intent) {
        store.dispatch(action);
        return;
      }
      client?.sendIntent(intent);
    },
    startHosting,
    connectToHost,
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
