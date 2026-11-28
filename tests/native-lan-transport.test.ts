// Нативный хост Android: адаптер Capacitor-плагина и автовыбор транспорта в LanBridge.
import { describe, expect, it, vi } from "vitest";
import type { PluginListenerHandle } from "@capacitor/core";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import {
  MemoryLanHub,
  createClientSession,
  createLanBridge,
  consumePendingNativeInviteUrl,
  createNativeLanHostTransport,
  isNativeLanHostAvailable,
  minimizeNativeApp,
  parsePortFromEndpoint,
  resolveHardwareBackAction,
  setNativeKeepScreenOn,
  subscribeNativeBackButton,
  subscribeNativeInviteUrl,
  type BridgeStore,
  type LanClientTransport,
  type LanServerPluginApi,
  type LanServerStartInfo,
  type RoomSnapshot,
} from "../src/net";

const START_INFO: LanServerStartInfo = {
  endpoint: "ws://192.168.43.1:8787",
  ips: ["192.168.43.1"],
  port: 8787,
};

class FakeLanServerPlugin implements LanServerPluginApi {
  readonly listeners = new Map<string, Set<(data: Record<string, unknown>) => void>>();
  onSendTo?: (peerId: string, payload: string) => void;
  onDisconnect?: (peerId: string) => void;

  start = vi.fn(async (_options?: { port?: number }) => START_INFO);
  stop = vi.fn(async () => undefined);
  sendTo = vi.fn(async ({ peerId, payload }: { peerId: string; payload: string }) => {
    this.onSendTo?.(peerId, payload);
  });
  broadcast = vi.fn(async (_options: { payload: string }) => undefined);
  disconnect = vi.fn(async ({ peerId }: { peerId: string }) => {
    this.onDisconnect?.(peerId);
  });
  consumePendingInviteUrl = vi.fn(async () => ({ url: "" }));
  setKeepScreenOn = vi.fn(async (_options: { enabled: boolean }) => undefined);
  minimizeApp = vi.fn(async () => undefined);
  addListener = vi.fn(
    async (
      eventName: string,
      listener: (data: Record<string, unknown>) => void,
    ): Promise<PluginListenerHandle> => {
      const set = this.listeners.get(eventName) ?? new Set();
      set.add(listener);
      this.listeners.set(eventName, set);
      return {
        remove: vi.fn(async () => {
          set.delete(listener);
        }),
      };
    },
  );
  removeAllListeners = vi.fn(async () => {
    this.listeners.clear();
  });

  emit(eventName: string, data: Record<string, unknown>): void {
    for (const listener of [...(this.listeners.get(eventName) ?? [])]) listener(data);
  }

  listenerCount(): number {
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }
}

/** Клиентский транспорт, который ходит в нативный хост через события плагина. */
class FakePeerTransport implements LanClientTransport {
  readonly peerId = "native-player";
  private messageHandler?: (raw: string) => void;
  private openHandler?: () => void;
  private closeHandler?: () => void;
  private errorHandler?: (error: unknown) => void;

  constructor(private readonly plugin: FakeLanServerPlugin) {}

  connect(): void {
    this.openHandler?.();
  }

  send(raw: string): void {
    this.plugin.emit("peerMessage", { peerId: this.peerId, payload: raw });
  }

  close(): void {
    this.closeHandler?.();
  }

  deliver(raw: string): void {
    this.messageHandler?.(raw);
  }

  onMessage(handler: (raw: string) => void): () => void {
    this.messageHandler = handler;
    return () => {
      this.messageHandler = undefined;
    };
  }

  onOpen(handler: () => void): () => void {
    this.openHandler = handler;
    return () => {
      this.openHandler = undefined;
    };
  }

  onClose(handler: () => void): () => void {
    this.closeHandler = handler;
    return () => {
      this.closeHandler = undefined;
    };
  }

  onError(handler: (error: unknown) => void): () => void {
    this.errorHandler = handler;
    return () => {
      this.errorHandler = undefined;
    };
  }
}

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

function createTestStore(initial: Parameters<typeof reduce>[0], deps: ReducerDeps): BridgeStore {
  let state = initial;
  const listeners = new Set<() => void>();
  const commit = (next: typeof state): void => {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getState: () => state,
    dispatch: (act) => commit(reduce(state, act, deps)),
    applyUpdater: (updater) => commit(updater(state)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function makeHostStore(deps: ReducerDeps): BridgeStore {
  return createTestStore(reduce(createInitialState(1_000), action.createRoom("Хост"), deps), deps);
}

function helloJson(roomCode: string, playerId: string, playerName: string): string {
  return JSON.stringify({ v: 1, type: "hello", roomCode, playerId, playerName });
}

describe("parsePortFromEndpoint", () => {
  it("достаёт порт из ws/wss и голого адреса, защищая от мусора", () => {
    expect(parsePortFromEndpoint("ws://192.168.1.42:8787")).toBe(8787);
    expect(parsePortFromEndpoint("192.168.0.1:9000")).toBe(9000);
    expect(parsePortFromEndpoint("wss://host.example:443/room?role=host")).toBe(443);
    expect(parsePortFromEndpoint("")).toBe(8787);
    expect(parsePortFromEndpoint("bogus")).toBe(8787);
    expect(parsePortFromEndpoint("ws://host:70000")).toBe(8787);
    expect(parsePortFromEndpoint("ws://host:0", 9999)).toBe(9999);
  });

  it("в Web/dev нативному хосту недоступен", () => {
    expect(isNativeLanHostAvailable()).toBe(false);
  });
});

describe("createNativeLanHostTransport", () => {
  it("регистрирует слушатели, стартует сервер и пробрасывает события", async () => {
    const plugin = new FakeLanServerPlugin(START_INFO);
    const onStarted = vi.fn();
    const errors: string[] = [];
    const transport = createNativeLanHostTransport({
      plugin,
      port: 9000,
      onStarted,
      onError: (message) => errors.push(message),
    });
    const joined: string[] = [];
    const left: string[] = [];
    const received: Array<[string, string]> = [];
    const opened: string[] = [];
    transport.onPeerConnect((id) => joined.push(id));
    transport.onPeerDisconnect((id) => left.push(id));
    transport.onPeerMessage((id, raw) => received.push([id, raw]));
    transport.onOpen(() => opened.push("open"));

    transport.start();
    await vi.waitFor(() => expect(onStarted).toHaveBeenCalledWith(START_INFO));
    expect(plugin.start).toHaveBeenCalledWith({ port: 9000 });
    expect(plugin.addListener.mock.calls.map((call) => call[0])).toEqual([
      "peerConnect",
      "peerDisconnect",
      "peerMessage",
      "serverError",
    ]);
    expect(opened).toEqual(["open"]);

    plugin.emit("peerConnect", { peerId: "p1" });
    plugin.emit("peerMessage", { peerId: "p1", payload: "привет" });
    plugin.emit("peerDisconnect", { peerId: "p1" });
    plugin.emit("serverError", { message: "порт занят" });
    expect(joined).toEqual(["p1"]);
    expect(received).toEqual([["p1", "привет"]]);
    expect(left).toEqual(["p1"]);
    expect(errors).toEqual(["порт занят"]);

    transport.sendTo("p1", "личное");
    transport.broadcast("общее");
    transport.disconnect("p1");
    await vi.waitFor(() => expect(plugin.disconnect).toHaveBeenCalledWith({ peerId: "p1" }));
    expect(plugin.sendTo).toHaveBeenCalledWith({ peerId: "p1", payload: "личное" });
    expect(plugin.broadcast).toHaveBeenCalledWith({ payload: "общее" });

    transport.stop();
    await vi.waitFor(() => expect(plugin.listenerCount()).toBe(0));
    expect(plugin.stop).toHaveBeenCalledTimes(1);
  });

  it("не роняет приложение на rejected-промисе плагина", async () => {
    const plugin = new FakeLanServerPlugin(START_INFO);
    plugin.sendTo.mockRejectedValueOnce(new Error("пир отключился"));
    const errors: string[] = [];
    const transport = createNativeLanHostTransport({ plugin, onError: (m) => errors.push(m) });

    transport.start();
    await vi.waitFor(() => expect(plugin.start).toHaveBeenCalledTimes(1));
    transport.sendTo("p1", "текст");
    await vi.waitFor(() => expect(errors).toContain("пир отключился"));
    transport.stop();
  });
});

describe("LanBridge с нативным хостом", () => {
  it("поднимает сервер на телефоне, обновляет endpoint и обменивается пакетами с клиентом", async () => {
    const deps = makeDeps();
    const store = makeHostStore(deps);
    const plugin = new FakeLanServerPlugin(START_INFO);
    const bridge = createLanBridge({
      store,
      isNativeHost: () => true,
      createNativeHostTransport: (options) =>
        createNativeLanHostTransport({ ...options, plugin }),
    });

    bridge.startHosting("ws://stale.example:8787");
    await vi.waitFor(() => expect(bridge.getSnapshot().endpoint).toBe(START_INFO.endpoint));
    expect(bridge.getSnapshot()).toMatchObject({ mode: "host", status: "connected" });
    expect(plugin.start).toHaveBeenCalledWith({ port: 8787 });

    const peer = new FakePeerTransport(plugin);
    plugin.onSendTo = (peerId, payload) => {
      if (peerId === peer.peerId) peer.deliver(payload);
    };
    plugin.emit("peerConnect", { peerId: peer.peerId });
    expect(bridge.getSnapshot().connectedPeers).toBe(1);

    let snapshot: RoomSnapshot | undefined;
    const client = createClientSession({
      transport: peer,
      roomCode: store.getState().roomCode,
      playerId: peer.peerId,
      playerName: "Гость",
      onSnapshot: (next) => {
        snapshot = next;
      },
    });
    client.connect();
    peer.send(helloJson(store.getState().roomCode, peer.peerId, "Гость"));

    await vi.waitFor(() =>
      expect(snapshot?.characters.some((c) => c.profileId === peer.peerId)).toBe(true),
    );
    expect(store.getState().characters.some((c) => c.profileId === peer.peerId)).toBe(true);

    const charId = store.getState().characters.find((c) => c.profileId === peer.peerId)!.id;
    store.dispatch(action.setLevel(charId, 3));
    await vi.waitFor(() =>
      expect(snapshot?.characters.find((c) => c.id === charId)?.level).toBe(3),
    );

    bridge.stop();
    expect(plugin.stop).toHaveBeenCalledTimes(1);
    expect(bridge.getSnapshot().mode).toBe("offline");
  });

  it("Web/dev по-прежнему использует relay-транспорт и не трогает плагин", () => {
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const store = makeHostStore(deps);
    const plugin = new FakeLanServerPlugin(START_INFO);
    const bridge = createLanBridge({
      store,
      isNativeHost: () => false,
      createNativeHostTransport: (options) => createNativeLanHostTransport({ ...options, plugin }),
      hostTransportFactory: () => hub.hostTransport,
    });

    bridge.startHosting("ws://relay.local:8787");
    expect(bridge.getSnapshot()).toMatchObject({
      mode: "host",
      status: "connected",
      endpoint: "ws://relay.local:8787",
    });
    expect(plugin.start).not.toHaveBeenCalled();

    const client = hub.createClientTransport("web-player");
    const snapshots: RoomSnapshot[] = [];
    client.onMessage((raw) => {
      const frame = JSON.parse(raw) as RoomSnapshot & { snapshot?: RoomSnapshot };
      if (frame.snapshot) snapshots.push(frame.snapshot);
    });
    client.connect();
    client.send(helloJson(store.getState().roomCode, "web-player", "Веб-игрок"));

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].characters.some((c) => c.profileId === "web-player")).toBe(true);
    bridge.stop();
  });
});

describe("resolveHardwareBackAction", () => {
  const base = () => createInitialState(1_000);

  it("закрывает обычную модалку, но не обходит curse-alert", () => {
    const deps = makeDeps();
    const regular = reduce(
      base(),
      action.openModal({ kind: "monster", editId: null }),
      deps,
    );
    expect(resolveHardwareBackAction(regular)).toBe("closeModal");

    const blocked = reduce(
      base(),
      action.openModal({ kind: "curse-alert", text: "Подтвердите проклятие" }),
      deps,
    );
    expect(resolveHardwareBackAction(blocked)).toBeNull();
  });

  it("возвращает minimize только с home и ведёт остальные экраны в домашнее меню", () => {
    expect(resolveHardwareBackAction({ ...base(), screen: "home" })).toBe("minimize");
    for (const screen of ["create-party", "join", "lobby", "admin", "player"] as const) {
      expect(resolveHardwareBackAction({ ...base(), screen })).toBe("home");
    }
    expect(resolveHardwareBackAction({ ...base(), screen: "new-character" })).toBe("home");
  });

  it("учитывает partyStarted и роль для карточки, боя, журнала и инфо-экранов", () => {
    const admin = { ...base(), role: "admin" as const, partyStarted: true };
    for (const screen of ["character", "battle", "journal", "stats", "rules", "settings"] as const) {
      expect(resolveHardwareBackAction({ ...admin, screen })).toBe("admin");
    }

    const player = { ...base(), role: "player" as const, partyStarted: true };
    for (const screen of ["character", "battle", "journal", "stats", "rules", "settings"] as const) {
      expect(resolveHardwareBackAction({ ...player, screen })).toBe("player");
    }

    const preGame = { ...base(), partyStarted: false };
    expect(resolveHardwareBackAction({ ...preGame, screen: "character" })).toBe("lobby");
    for (const screen of ["stats", "rules", "settings"] as const) {
      expect(resolveHardwareBackAction({ ...preGame, screen })).toBe("home");
    }
  });
});

describe("нативные хелперы вне Android", () => {
  it("безопасно работают no-op в Web/dev", async () => {
    expect(() => setNativeKeepScreenOn(true)).not.toThrow();
    await expect(consumePendingNativeInviteUrl()).resolves.toBeNull();

    const onInvite = vi.fn();
    const onBack = vi.fn();
    const unsubscribeInvite = subscribeNativeInviteUrl(onInvite);
    const unsubscribeBack = subscribeNativeBackButton(onBack);

    expect(() => {
      unsubscribeInvite();
      unsubscribeBack();
      minimizeNativeApp();
    }).not.toThrow();
    expect(onInvite).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
  });
});
