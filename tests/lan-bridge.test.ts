// Интеграция LAN-моста: маппинг Action → PlayerIntent, WebSocket-адаптеры и связка со стором.
import { describe, expect, it, vi } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import type { GameState } from "../src/model/types";
import {
  MemoryLanHub,
  actionToPlayerIntent,
  createLanBridge,
  createClientSession,
  createWebSocketClientTransport,
  createWebSocketRelayHostTransport,
  parseClientMessage,
  withRelayQuery,
  type BridgeStore,
  type LanBridge,
  type WebSocketEventLike,
  type WebSocketLike,
} from "../src/net";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

// ---------------------------------------------------------------------------
// Мок WebSocket: полностью синхронный, позволяет проверять кадры и события.
// ---------------------------------------------------------------------------

class FakeWebSocket implements WebSocketLike {
  static instances: FakeWebSocket[] = [];

  readonly url: string;
  readyState = 0;
  readonly sent: string[] = [];
  private readonly listeners = new Map<string, Set<(event: WebSocketEventLike) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    if (this.readyState !== 1) throw new Error("Сокет закрыт");
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.emit("close", {});
  }

  addEventListener(type: string, listener: (event: WebSocketEventLike) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: (event: WebSocketEventLike) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  open(): void {
    this.readyState = 1;
    this.emit("open", {});
  }

  receive(data: string | unknown): void {
    this.emit("message", { data });
  }

  emit(type: string, event: WebSocketEventLike): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event);
  }
}

function freshSockets(): void {
  FakeWebSocket.instances = [];
}

// ---------------------------------------------------------------------------
// Изолированный стор для проверки bridge без localStorage и глобального стора.
// ---------------------------------------------------------------------------

interface TestStore extends BridgeStore {
  listenersCount(): number;
}

function createTestStore(initial: GameState, deps: ReducerDeps): TestStore {
  let state = initial;
  const listeners = new Set<() => void>();
  const commit = (next: GameState): void => {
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
    listenersCount: () => listeners.size,
  };
}

function makeHostStore(deps: ReducerDeps): TestStore {
  return createTestStore(reduce(createInitialState(1_000), action.createRoom("Хост"), deps), deps);
}

function makeClientStore(playerId: string, name: string, deps: ReducerDeps): TestStore {
  return createTestStore(
    {
      ...createInitialState(1_000),
      screen: "lobby",
      role: "player",
      localPlayerId: playerId,
      lastUsedName: name,
      selectedProfileId: playerId,
      partyStarted: false,
      characters: [],
      events: [],
      curseAcks: [],
      battle: null,
      diceValue: null,
      modal: { kind: "none" },
      activeCharacterId: "",
    },
    deps,
  );
}

function charOf(state: GameState, profileId: string) {
  return state.characters.find((c) => c.profileId === profileId)!;
}

describe("actionToPlayerIntent", () => {
  it("мапит все разрешённые действия игрока в PlayerIntent", () => {
    expect(actionToPlayerIntent(action.setGender("c1", "Женский"))).toEqual({
      type: "setGender",
      charId: "c1",
      gender: "Женский",
    });
    for (const type of ["setRace", "setRace2", "setClass", "setClass2"] as const) {
      expect(actionToPlayerIntent(action[type]("c1", "Дварф"))).toEqual({
        type,
        charId: "c1",
        value: "Дварф",
      });
    }
    for (const type of ["toggleHalfBlood", "toggleSuperMunchkin"] as const) {
      expect(actionToPlayerIntent(action[type]("c1"))).toEqual({ type, charId: "c1" });
    }
    expect(actionToPlayerIntent(action.ackCurse("ack-1"))).toEqual({
      type: "ackCurse",
      ackId: "ack-1",
    });
    expect(actionToPlayerIntent(action.rollDice())).toEqual({ type: "rollDice" });
    expect(actionToPlayerIntent(action.dismissDice("roll-1"))).toEqual({
      type: "dismissDice",
      rollId: "roll-1",
    });
  });

  it("возвращает null для локальной навигации и действий хоста", () => {
    expect(actionToPlayerIntent(action.go("rules"))).toBeNull();
    expect(actionToPlayerIntent(action.openModal({ kind: "none" }))).toBeNull();
    expect(actionToPlayerIntent(action.setRulesQuery("кубик"))).toBeNull();
    expect(actionToPlayerIntent(action.closeModal())).toBeNull();
    expect(actionToPlayerIntent(action.stepLevel("c1", 1))).toBeNull();
    expect(actionToPlayerIntent(action.setLevel("c1", 9))).toBeNull();
    expect(actionToPlayerIntent(action.startBattle("c1"))).toBeNull();
    expect(actionToPlayerIntent(action.finishBattle("win"))).toBeNull();
  });
});

describe("WebSocket-транспорты", () => {
  it("клиент отправляет hello и безопасно работает с закрытым сокетом", () => {
    freshSockets();
    const transport = createWebSocketClientTransport("ws://relay.local:8787", FakeWebSocket);
    const opened: string[] = [];
    const messages: string[] = [];
    const closed: string[] = [];
    transport.onOpen(() => opened.push("open"));
    transport.onMessage((raw) => messages.push(raw));
    transport.onClose(() => closed.push("close"));
    const session = createClientSession({
      transport,
      roomCode: "ROOM1",
      playerId: "p1",
      playerName: "Игрок",
      onSnapshot: () => undefined,
    });

    transport.send("до open");
    expect(FakeWebSocket.instances).toHaveLength(0);

    session.connect();
    const socket = FakeWebSocket.instances[0];
    expect(socket.url).toBe("ws://relay.local:8787");
    socket.open();
    expect(opened).toEqual(["open"]);

    const hello = parseClientMessage(socket.sent[0]);
    expect(hello?.type).toBe("hello");
    expect(hello).toMatchObject({ roomCode: "ROOM1", playerId: "p1", playerName: "Игрок" });

    socket.receive(42); // не текстовый фрейм
    expect(messages).toEqual([]);
    socket.receive(JSON.stringify({ v: 1, type: "pong", ts: 7 }));
    expect(messages).toHaveLength(1);

    transport.close();
    expect(closed).toEqual(["close"]);
    transport.send("после close");
    transport.close();
    expect(socket.sent).toHaveLength(1);
    expect(closed).toEqual(["close"]);
  });

  it("клиентский URL получает relay-параметры только один раз", () => {
    expect(withRelayQuery("ws://relay:8787", "client", "ROOM 1")).toBe(
      "ws://relay:8787?role=client&room=ROOM%201",
    );
    expect(withRelayQuery("ws://relay:8787?role=client&room=X", "client", "ROOM1")).toBe(
      "ws://relay:8787?role=client&room=X",
    );
  });

  it("хост через relay маршрутизирует peer-join, peer-msg, peer-leave и команды", () => {
    freshSockets();
    const transport = createWebSocketRelayHostTransport("ws://relay.local:8787", "ROOM1", FakeWebSocket);
    const joined: string[] = [];
    const left: string[] = [];
    const received: Array<[string, string]> = [];
    transport.onPeerConnect((id) => joined.push(id));
    transport.onPeerDisconnect((id) => left.push(id));
    transport.onPeerMessage((id, raw) => received.push([id, raw]));

    transport.start();
    const socket = FakeWebSocket.instances[0];
    socket.open();
    const url = new URL(socket.url);
    expect(url.searchParams.get("role")).toBe("host");
    expect(url.searchParams.get("room")).toBe("ROOM1");

    socket.receive(JSON.stringify({ relay: "peer-join", peerId: "p1" }));
    socket.receive(JSON.stringify({ relay: "peer-join", peerId: "p2" }));
    expect(joined).toEqual(["p1", "p2"]);

    socket.receive(JSON.stringify({ relay: "peer-msg", peerId: "p1", payload: "привет" }));
    expect(received).toEqual([["p1", "привет"]]);

    transport.sendTo("p1", "личное");
    transport.broadcast("общее");
    transport.disconnect("p2");
    expect(socket.sent.map((raw) => JSON.parse(raw))).toEqual([
      { relay: "send", peerId: "p1", payload: "личное" },
      { relay: "broadcast", payload: "общее" },
      { relay: "kick", peerId: "p2" },
    ]);

    socket.receive(JSON.stringify({ relay: "peer-leave", peerId: "p2" }));
    expect(left).toEqual(["p2"]);

    socket.close();
    expect(left).toEqual(["p2", "p1"]);
    expect(() => transport.broadcast("после close")).not.toThrow();
    expect(socket.sent).toHaveLength(3);
  });
});

describe("LanBridge и стор", () => {
  it("офлайн-режим работает локально и не создаёт сетевых transports", () => {
    freshSockets();
    const deps = makeDeps();
    const store = makeHostStore(deps);
    const bridge = createLanBridge({ store });
    const before = store.getState().characters[0];

    bridge.dispatch(action.setLevel(before.id, 4));

    expect(bridge.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(store.getState().characters[0].level).toBe(4);
    expect(FakeWebSocket.instances).toHaveLength(0);
    bridge.stop();
  });

  it("хост автоматически рассылает новый snapshot после изменения уровня", () => {
    freshSockets();
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const store = makeHostStore(deps);
    const sendTo = vi.spyOn(hub.hostTransport, "sendTo");
    const bridge = createLanBridge({
      store,
      hostTransportFactory: () => hub.hostTransport,
    });
    bridge.startHosting("memory://host");
    expect(bridge.getSnapshot().mode).toBe("host");

    const clientTransport = hub.createClientTransport("viewer");
    const snapshots: string[] = [];
    clientTransport.onMessage((raw) => snapshots.push(raw));
    clientTransport.connect();
    clientTransport.send(
      JSON.stringify({
        v: 1,
        type: "hello",
        roomCode: store.getState().roomCode,
        playerId: "viewer",
        playerName: "Зритель",
      }),
    );
    expect(snapshots.length).toBe(1);
    const sendsBefore = sendTo.mock.calls.length;

    const hostCharId = store.getState().characters[0].id;
    store.dispatch(action.setLevel(hostCharId, 5));

    expect(sendTo.mock.calls.length).toBe(sendsBefore + 1);
    expect(snapshots).toHaveLength(2);
    const frame = JSON.parse(snapshots[1]);
    expect(frame.type).toBe("snapshot");
    expect(frame.snapshot.characters.find((c: { id: string }) => c.id === hostCharId).level).toBe(5);
    expect(store.getState().role).toBe("admin");
    bridge.stop();
  });

  it("клиент отправляет setRace интентом и применяет snapshot, а навигация остаётся локальной", () => {
    freshSockets();
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const hostStore = makeHostStore(deps);
    const clientStore = makeClientStore("player-a", "Игрок A", deps);

    const hostBridge: LanBridge = createLanBridge({
      store: hostStore,
      hostTransportFactory: () => hub.hostTransport,
    });
    const clientBridge: LanBridge = createLanBridge({
      store: clientStore,
      clientTransportFactory: () => hub.createClientTransport("player-a"),
    });

    hostBridge.startHosting("memory://host");
    clientBridge.connectToHost({
      endpoint: "memory://client",
      roomCode: hostStore.getState().roomCode,
      playerName: "Игрок A",
    });

    expect(clientBridge.getSnapshot()).toMatchObject({ mode: "client", status: "connected" });
    expect(clientStore.getState().characters.map((c) => c.profileId)).toContain("player-a");

    hostStore.dispatch(action.startParty());
    expect(clientStore.getState().screen).toBe("player");

    const charId = charOf(hostStore.getState(), "player-a").id;
    const beforeEvents = hostStore.getState().events.length;
    clientBridge.dispatch(action.setRace(charId, "Дварф"));

    expect(charOf(hostStore.getState(), "player-a").race).toBe("Дварф");
    expect(charOf(clientStore.getState(), "player-a").race).toBe("Дварф");
    expect(hostStore.getState().events).toHaveLength(beforeEvents + 1);

    clientBridge.dispatch(action.go("rules"));
    expect(clientStore.getState().screen).toBe("rules");
    expect(hostStore.getState().screen).toBe("admin");

    clientBridge.disconnectLan();
    expect(clientBridge.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(hub.getPeerIds()).toHaveLength(0);
    expect(hostBridge.getSnapshot().connectedPeers).toBe(0);

    clientBridge.dispatch(action.go("home"));
    expect(clientStore.getState().screen).toBe("home");
    hostBridge.stop();
  });

  it("клиент без localPlayerId получает новый id и меняет своего персонажа", () => {
    freshSockets();
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const hostStore = makeHostStore(deps);
    const clientStore = makeClientStore("", "Игрок A", deps);

    const hostBridge = createLanBridge({
      store: hostStore,
      hostTransportFactory: () => hub.hostTransport,
    });
    const clientBridge = createLanBridge({
      store: clientStore,
      clientTransportFactory: () => hub.createClientTransport(undefined),
    });

    hostBridge.startHosting("memory://host");
    clientBridge.connectToHost({
      endpoint: "memory://client",
      roomCode: hostStore.getState().roomCode,
      playerName: "Игрок A",
    });

    const playerId = clientStore.getState().localPlayerId;
    expect(playerId.trim()).not.toBe("");
    expect(clientStore.getState().selectedProfileId).toBe(playerId);
    expect(hostStore.getState().characters.map((c) => c.profileId)).toContain(playerId);

    hostStore.dispatch(action.startParty());
    const charId = charOf(hostStore.getState(), playerId).id;
    clientBridge.dispatch(action.openCharacter(charId));
    clientBridge.dispatch(action.setGender(charId, "Женский"));

    expect(charOf(hostStore.getState(), playerId).gender).toBe("Женский");
    expect(charOf(clientStore.getState(), playerId).gender).toBe("Женский");

    clientBridge.stop();
    hostBridge.stop();
  });

  it("disconnectLan снимает подписку стора и не оставляет рассылку", () => {
    freshSockets();
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const store = makeHostStore(deps);
    const bridge = createLanBridge({
      store,
      hostTransportFactory: () => hub.hostTransport,
    });
    const storeListeners = store.listenersCount();

    bridge.startHosting("memory://host");
    expect(store.listenersCount()).toBe(storeListeners + 1);

    bridge.disconnectLan();
    expect(store.listenersCount()).toBe(storeListeners);
    expect(bridge.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });

    store.dispatch(action.setLevel(store.getState().characters[0].id, 7));
    expect(store.getState().characters[0].level).toBe(7);
  });
});

describe("LAN: регрессии удаления партии (Task 061)", () => {
  interface PartyNetwork {
    hub: MemoryLanHub;
    hostStore: TestStore;
    storeA: TestStore;
    storeB: TestStore;
    hostBridge: LanBridge;
    bridgeA: LanBridge;
    bridgeB: LanBridge;
    cleanup(): void;
  }

  function makePartyNetwork(flushDelayMs: number): PartyNetwork {
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const hostStore = makeHostStore(deps);
    const storeA = makeClientStore("player-a", "Игрок A", deps);
    const storeB = makeClientStore("player-b", "Игрок B", deps);
    const hostBridge = createLanBridge({
      store: hostStore,
      hostTransportFactory: () => hub.hostTransport,
      roomClosedFlushDelayMs: flushDelayMs,
    });
    const timings = {
      heartbeatIntervalMs: 10,
      heartbeatTimeoutMs: 60,
      reconnectBaseDelayMs: 10,
      reconnectMaxDelayMs: 20,
    };
    const bridgeA = createLanBridge({
      store: storeA,
      clientTransportFactory: () => hub.createClientTransport("player-a"),
      ...timings,
    });
    const bridgeB = createLanBridge({
      store: storeB,
      clientTransportFactory: () => hub.createClientTransport("player-b"),
      ...timings,
    });

    hostBridge.startHosting("memory://host");
    bridgeA.connectToHost({
      endpoint: "memory://a",
      roomCode: hostStore.getState().roomCode,
      playerName: "Игрок A",
    });
    bridgeB.connectToHost({
      endpoint: "memory://b",
      roomCode: hostStore.getState().roomCode,
      playerName: "Игрок B",
    });
    hostStore.dispatch(action.startParty());

    return {
      hub,
      hostStore,
      storeA,
      storeB,
      hostBridge,
      bridgeA,
      bridgeB,
      cleanup: () => {
        bridgeA.stop();
        bridgeB.stop();
        hostBridge.stop();
      },
    };
  }

  it("удаление партии хостом очищает партию у всех клиентов, выводит на home, не даёт реконнектиться и сохраняет статистику", async () => {
    const net = makePartyNetwork(30);
    expect(net.storeA.getState().screen).toBe("player");
    expect(net.storeB.getState().screen).toBe("player");
    expect(net.hub.getPeerIds()).toHaveLength(2);

    const seedHistory = (store: TestStore, profileId: string) => {
      const base = store.getState();
      store.applyUpdater((prev) => ({
        ...prev,
        profiles: [
          ...prev.profiles.filter((p) => p.id !== profileId),
          { id: profileId, name: `Профиль ${profileId}`, plays: 2, wins: 1 },
        ],
        history: {
          ...prev.history,
          [profileId]: [
            {
              sessionKey: `OLD:${profileId}`,
              profileId,
              sessionCharacterId: `char-${profileId}`,
              roomCode: "OLD",
              name: `Профиль ${profileId}`,
              archivedAt: 500,
              maxPower: 12,
              fights: 4,
              wins: 2,
              losses: 1,
              escapes: 1,
              otherOutcomes: 0,
              assists: 1,
              stolenGood: 1,
              stolenBad: 0,
              cursesGot: 0,
              cursesThrown: 1,
              bestMargin: 3,
              raceChoices: { Эльф: 2 },
              classChoices: { Вор: 2 },
              comboChoices: {},
              events: [],
              winner: true,
              winnerNames: ["Профиль"],
            },
          ],
        },
      }));
      return base.localPlayerId;
    };
    const localIdA = seedHistory(net.storeA, "player-a");
    const localIdB = seedHistory(net.storeB, "player-b");
    const profilesBeforeA = net.storeA.getState().profiles;
    const profilesBeforeB = net.storeB.getState().profiles;
    const historyBeforeA = net.storeA.getState().history;
    const historyBeforeB = net.storeB.getState().history;
    const hostLocalIdBefore = net.hostStore.getState().localPlayerId;
    const hostProfilesBefore = net.hostStore.getState().profiles;
    const hostHistoryBefore = net.hostStore.getState().history;

    // Путь SettingsScreen: closeRoom(party-deleted), затем локальный delete-party.
    await net.hostBridge.closeRoom("party-deleted");
    net.hostBridge.dispatch(action.deleteParty());

    await vi.waitFor(() => {
      expect(net.hostStore.getState().roomCode).toBe("");
      expect(net.hostStore.getState().characters).toHaveLength(0);
    });
    expect(net.hostBridge.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.hostStore.getState().localPlayerId).toBe(hostLocalIdBefore);
    expect(net.hostStore.getState().profiles).toEqual(hostProfilesBefore);
    expect(net.hostStore.getState().history).toEqual(hostHistoryBefore);

    for (const store of [net.storeA, net.storeB]) {
      expect(store.getState().roomCode).toBe("");
      expect(store.getState().characters).toHaveLength(0);
      expect(store.getState().screen).toBe("home");
      expect(store.getState().toast).toBe("Хост удалил партию");
    }
    expect(net.storeA.getState().localPlayerId).toBe(localIdA);
    expect(net.storeB.getState().localPlayerId).toBe(localIdB);
    expect(net.storeA.getState().profiles).toEqual(profilesBeforeA);
    expect(net.storeB.getState().profiles).toEqual(profilesBeforeB);
    expect(net.storeA.getState().history).toEqual(historyBeforeA);
    expect(net.storeB.getState().history).toEqual(historyBeforeB);
    expect(net.storeA.getState().history["player-a"]).toHaveLength(1);
    expect(net.storeB.getState().history["player-b"]).toHaveLength(1);
    expect(net.bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.bridgeB.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.hub.getPeerIds()).toHaveLength(0);

    // Ждём, пока сработали бы таймеры реконнекта/heartbeat: клиенты не возвращаются.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(net.hub.getPeerIds()).toHaveLength(0);
    expect(net.bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.bridgeB.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.storeA.getState().screen).toBe("home");
    expect(net.storeB.getState().screen).toBe("home");
    expect(net.storeA.getState().toast).toBe("Хост удалил партию");
    expect(net.storeB.getState().toast).toBe("Хост удалил партию");

    net.cleanup();
  });

  it("удаление партии обычным клиентом отключает только его, а партия хоста и других живёт", async () => {
    const net = makePartyNetwork(20);
    const hostCharactersBefore = net.hostStore.getState().characters.length;
    expect(net.hub.getPeerIds()).toHaveLength(2);

    // SettingsScreen обычного клиента: локальное удаление без закрытия комнаты хоста.
    net.bridgeA.disconnectLan();
    net.bridgeA.dispatch(action.deleteParty());

    expect(net.storeA.getState().roomCode).toBe("");
    expect(net.storeA.getState().characters).toHaveLength(0);
    expect(net.storeA.getState().screen).toBe("home");
    expect(net.bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.hub.getPeerIds()).toEqual(["player-b"]);

    expect(net.hostBridge.getSnapshot()).toMatchObject({
      mode: "host",
      status: "connected",
      connectedPeers: 1,
    });
    expect(net.hostStore.getState().roomCode).not.toBe("");
    expect(net.hostStore.getState().partyStarted).toBe(true);
    expect(net.hostStore.getState().characters).toHaveLength(hostCharactersBefore);
    expect(net.storeB.getState().roomCode).toBe(net.hostStore.getState().roomCode);
    expect(net.storeB.getState().screen).toBe("player");
    expect(net.storeB.getState().characters).toHaveLength(hostCharactersBefore);
    expect(net.bridgeB.getSnapshot()).toMatchObject({ mode: "client", status: "connected" });

    // Партия хоста продолжает синхронизироваться со вторым клиентом.
    const hostCharId = net.hostStore.getState().characters[0].id;
    net.hostStore.dispatch(action.setLevel(hostCharId, 6));
    expect(net.storeB.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(6);

    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(net.hub.getPeerIds()).toEqual(["player-b"]);
    expect(net.bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(net.hostStore.getState().partyStarted).toBe(true);
    expect(net.storeB.getState().screen).toBe("player");

    net.cleanup();
  });

  it("клиент-Вор синхронизирует удачную и провальную кражу всем участникам", () => {
    const net = makePartyNetwork(10);
    const charA = charOf(net.hostStore.getState(), "player-a");
    net.bridgeA.dispatch(action.setClass(charA.id, "Вор"));
    expect(charOf(net.hostStore.getState(), "player-a").cls).toBe("Вор");

    // Итент выбирает владельца по персонажу, поэтому маппинг проверяем с состоянием.
    expect(actionToPlayerIntent(action.recordTheft(charA.id, true), net.storeA.getState())).toEqual({
      type: "recordTheft",
      playerId: "player-a",
      success: true,
    });

    net.bridgeA.dispatch(action.recordTheft(charA.id, true));
    expect(charOf(net.hostStore.getState(), "player-a").stolenGood).toBe(1);
    expect(charOf(net.storeA.getState(), "player-a").stolenGood).toBe(1);
    expect(charOf(net.storeB.getState(), "player-a").stolenGood).toBe(1);
    expect(
      net.hostStore.getState().events.some((e) => e.label === "Игрок A: воровство — удачно"),
    ).toBe(true);
    expect(
      net.storeB.getState().events.some((e) => e.label === "Игрок A: воровство — удачно"),
    ).toBe(true);

    net.bridgeA.dispatch(action.recordTheft(charA.id, false));
    expect(charOf(net.hostStore.getState(), "player-a").stolenBad).toBe(1);
    expect(charOf(net.storeA.getState(), "player-a").stolenBad).toBe(1);
    expect(charOf(net.storeB.getState(), "player-a").stolenBad).toBe(1);
    expect(
      net.storeB.getState().events.some((e) => e.label === "Игрок A: воровство — провал"),
    ).toBe(true);

    net.cleanup();
  });

  it("хост отклоняет воровство от клиента-не-Вора и за чужого персонажа", () => {
    const net = makePartyNetwork(10);
    const charA = charOf(net.hostStore.getState(), "player-a");
    const charB = charOf(net.hostStore.getState(), "player-b");

    // Клиент B пытается записать кражу за своего не-Вора.
    net.bridgeB.dispatch(action.recordTheft(charB.id, true));
    expect(net.bridgeB.getSnapshot().lastError).toContain("FORBIDDEN");
    expect(charOf(net.hostStore.getState(), "player-b").stolenGood).toBe(0);

    // Делаем A Вором; клиент B пытается записать кражу чужому персонажу.
    net.hostStore.dispatch(action.setClass(charA.id, "Вор"));
    net.bridgeB.dispatch(action.recordTheft(charA.id, true));
    expect(net.bridgeB.getSnapshot().lastError).toContain("FORBIDDEN");
    expect(charOf(net.hostStore.getState(), "player-a").stolenGood).toBe(0);
    expect(charOf(net.storeA.getState(), "player-a").stolenGood).toBe(0);

    net.cleanup();
  });
});
