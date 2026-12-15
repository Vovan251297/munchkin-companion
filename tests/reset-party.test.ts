// Доменные экшены управления партией: resetParty и deleteParty.
import { describe, expect, it } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { archiveCharacters } from "../src/model/history";
import { createInitialState } from "../src/model/state";
import type { GameState } from "../src/model/types";
import { createDemoState } from "./fixtures";
import {
  MemoryLanHub,
  applyRoomSnapshot,
  createClientSession,
  createHostSession,
  createLanBridge,
  type BridgeStore,
  type ClientSession,
  type HostCommand,
  type HostSession,
  type LanBridge,
  type LanErrorCode,
  type LanStatus,
  type MemoryClientTransport,
} from "../src/net";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5, // d6 = 4
    newId: () => `id-${++n}`,
  };
}

function makeAdventuringState(): GameState {
  const base = createDemoState(1_000);
  const history = archiveCharacters({}, base.characters, {
    roomCode: "OLD01",
    archivedAt: 500,
    events: base.events,
  });
  const state: GameState = {
    ...base,
    role: "admin",
    screen: "admin",
    roomCode: "ROOM1",
    partyStarted: true,
    localPlayerId: "host-id",
    lastUsedName: "Хост",
    selectedProfileId: base.characters[0].profileId,
    activeCharacterId: base.characters[0].id,
    settings: { ...base.settings, turnSeconds: 77, fightSeconds: 44, turnTimer: true },
    history,
  };

  const [first, second] = state.characters;
  Object.assign(first, {
    level: 9,
    bonus: 5,
    race: "Эльф",
    race2: "Орк",
    halfBlood: true,
    cls: "Вор",
    cls2: "Бард",
    superMunchkin: true,
    cursed: true,
    gender: "Женский",
  });
  Object.assign(second, {
    level: 12,
    bonus: 7,
    race: "Дварф",
    cls: "Воин",
    cursed: true,
  });
  state.battle = {
    id: "battle-1",
    heroId: first.id,
    helperId: second.id,
    monsters: [{ id: "m1", name: "Гоблин", power: 3 }],
    heroBonus: 1,
    heroDebuff: 0,
    monsterBonus: 0,
    monsterDebuff: 0,
    startedAt: 1_000,
  };
  state.curseAcks = [
    {
      id: "ack1",
      battleKey: "k",
      charId: first.id,
      ownerProfileId: first.profileId,
      participant: "hero",
      audience: "admin",
      acknowledged: false,
    },
  ];
  state.diceValue = 5;
  state.timerRunning = true;
  state.timerLeft = 12;
  state.modal = { kind: "result" };
  return state;
}

interface LanHarness {
  hub: MemoryLanHub;
  host: HostSession;
  deps: ReducerDeps;
  roomCode: string;
  dispatch(command: HostCommand): void;
  getState(): GameState;
}

function makeHost(): LanHarness {
  const deps = makeDeps();
  const hub = new MemoryLanHub();
  let state: GameState = createInitialState(1_000);
  const dispatch = (command: HostCommand): void => {
    state = typeof command === "function" ? command(state) : reduce(state, command, deps);
  };
  dispatch(action.createRoom("Хост"));
  const host = createHostSession({
    transport: hub.hostTransport,
    getState: () => state,
    dispatch,
    deps,
  });
  return { hub, host, deps, roomCode: state.roomCode, dispatch, getState: () => state };
}

function charOf(state: GameState, profileId: string) {
  return state.characters.find((c) => c.profileId === profileId)!;
}

interface ClientHarness {
  transport: MemoryClientTransport;
  session: ClientSession;
  errors: LanErrorCode[];
  statuses: LanStatus[];
  getState(): GameState;
}

function makeClient(hub: MemoryLanHub, roomCode: string, playerId: string, name: string): ClientHarness {
  const transport = hub.createClientTransport(playerId);
  let state: GameState = {
    ...createInitialState(1_000),
    screen: "lobby",
    role: "player",
    localPlayerId: playerId,
    lastUsedName: name,
    selectedProfileId: playerId,
    partyStarted: false,
    characters: [],
    profiles: [],
    history: {},
    events: [],
    battle: null,
    curseAcks: [],
    diceValue: null,
    toast: "",
    modal: { kind: "none" },
    activeCharacterId: "",
    adminIndex: 0,
  };
  const errors: LanErrorCode[] = [];
  const statuses: LanStatus[] = [];
  const session = createClientSession({
    transport,
    roomCode,
    playerId,
    playerName: name,
    onSnapshot: (snapshot) => {
      state = applyRoomSnapshot(state, snapshot);
    },
    onError: (code) => errors.push(code),
    onStatusChange: (status) => statuses.push(status),
  });
  session.connect();
  return { transport, session, errors, statuses, getState: () => state };
}

describe("action.resetParty", () => {
  it("сбрасывает прогресс хоста, сохраняя комнату, состав и историю", () => {
    const state = makeAdventuringState();
    const next = reduce(state, action.resetParty(), makeDeps());
    expect(next).not.toBe(state);

    expect(next.characters).toHaveLength(state.characters.length);
    for (const [index, char] of next.characters.entries()) {
      const before = state.characters[index];
      expect(char.id).toBe(before.id);
      expect(char.profileId).toBe(before.profileId);
      expect(char.name).toBe(before.name);
      expect(char.gender).toBe(before.gender);
      expect(char.level).toBe(1);
      expect(char.bonus).toBe(0);
      expect(char.race).toBe("Человек");
      expect(char.race2).toBeNull();
      expect(char.halfBlood).toBe(false);
      expect(char.cls).toBe("Без класса");
      expect(char.cls2).toBeNull();
      expect(char.superMunchkin).toBe(false);
      expect(char.cursed).toBe(false);
    }

    expect(next.battle).toBeNull();
    expect(next.curseAcks).toEqual([]);
    expect(next.diceValue).toBeNull();
    expect(next.timerRunning).toBe(false);
    expect(next.timerLeft).toBe(state.settings.turnSeconds);
    expect(next.modal).toEqual({ kind: "none" });
    expect(next.events).toHaveLength(1);
    expect(next.events[0].label).toBe("Партия сброшена — начата новая игра");
    expect(next.toast).toBe("Партия сброшена");

    expect(next.roomCode).toBe(state.roomCode);
    expect(next.partyStarted).toBe(state.partyStarted);
    expect(next.settings).toEqual(state.settings);
    expect(next.history).toEqual(state.history);
    expect(next.localPlayerId).toBe(state.localPlayerId);
    expect(next.lastUsedName).toBe(state.lastUsedName);
    expect(next.screen).toBe(state.screen);
    expect(next.activeCharacterId).toBe(state.activeCharacterId);
    expect(next.selectedProfileId).toBe(state.selectedProfileId);
    // Исходное состояние не мутируется.
    expect(state.characters[0].level).toBe(9);
    expect(state.battle).not.toBeNull();
  });

  it("недоступен игроку: состояние возвращается без изменений", () => {
    const state = { ...makeAdventuringState(), role: "player" as const };
    expect(reduce(state, action.resetParty(), makeDeps())).toBe(state);
  });
});

describe("LAN: синхронизация resetParty", () => {
  it("сбрасывает всех игроков и бой на клиенте, не разрывая соединение", () => {
    const h = makeHost();
    const client = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    expect(h.host.getConnectedPeerIds()).toEqual(["player-a"]);

    h.dispatch(action.startParty());
    h.host.broadcastState();
    const charA = h.getState().characters.find((c) => c.profileId === "player-a")!;
    h.dispatch(action.setLevel(charA.id, 9));
    h.dispatch(action.toggleCurse(charA.id));
    h.dispatch(action.rollDice());
    h.dispatch(action.startBattle(charA.id, 16));
    h.host.broadcastState();

    const before = client.getState().characters.find((c) => c.profileId === "player-a")!;
    expect(before.level).toBe(9);
    expect(before.cursed).toBe(true);
    expect(client.getState().battle).not.toBeNull();
    expect(client.getState().curseAcks.length).toBeGreaterThan(0);

    h.dispatch(action.resetParty());
    h.host.broadcastState();

    const after = client.getState().characters.find((c) => c.profileId === "player-a")!;
    expect(after.level).toBe(1);
    expect(after.bonus).toBe(0);
    expect(after.race).toBe("Человек");
    expect(after.cls).toBe("Без класса");
    expect(after.cursed).toBe(false);
    expect(client.getState().battle).toBeNull();
    expect(client.getState().curseAcks).toEqual([]);
    expect(client.getState().diceValue).toBeNull();
    expect(client.getState().timerRunning).toBe(false);
    expect(client.getState().timerLeft).toBe(h.getState().settings.turnSeconds);
    expect(client.getState().events.map((event) => event.label)).toEqual([
      "Партия сброшена — начата новая игра",
    ]);
    // Комната и личность клиента остаются теми же.
    expect(client.getState().roomCode).toBe(h.roomCode);
    expect(client.getState().partyStarted).toBe(true);
    expect(client.getState().localPlayerId).toBe("player-a");
    expect(client.getState().role).toBe("player");
    expect(client.getState().activeCharacterId).toBe(after.id);
    expect(client.errors).toEqual([]);
    expect(client.statuses).toContain("connected");
    expect(client.session.getStatus()).toBe("connected");
    expect(h.host.getConnectedPeerIds()).toEqual(["player-a"]);
  });

  it("через lanBridge сбрасывает хоста и двух клиентов в бою, оставляя LAN подключённой", () => {
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const createStore = (initial: GameState, initialDispatch?: HostCommand): {
      store: BridgeStore;
      getState(): GameState;
    } => {
      let state = initialDispatch
        ? typeof initialDispatch === "function"
          ? initialDispatch(initial)
          : reduce(initial, initialDispatch, deps)
        : initial;
      const listeners = new Set<() => void>();
      const commit = (next: GameState): void => {
        if (next === state) return;
        state = next;
        listeners.forEach((l) => l());
      };
      return {
        store: {
          getState: () => state,
          dispatch: (act) => commit(reduce(state, act, deps)),
          applyUpdater: (updater) => commit(updater(state)),
          subscribe: (listener) => {
            listeners.add(listener);
            return () => {
              listeners.delete(listener);
            };
          },
        },
        getState: () => state,
      };
    };

    const makeClientSide = (playerId: string, name: string) => {
      const base = createInitialState(1_000);
      return createStore({
        ...base,
        screen: "lobby",
        role: "player",
        localPlayerId: playerId,
        selectedProfileId: playerId,
        lastUsedName: name,
        partyStarted: false,
        characters: [],
        events: [],
        curseAcks: [],
        battle: null,
        diceValue: null,
        modal: { kind: "none" },
        activeCharacterId: "",
      });
    };
    const host = createStore(createInitialState(1_000), action.createRoom("Хост"));
    const clientA = makeClientSide("player-a", "Игрок A");
    const clientB = makeClientSide("player-b", "Игрок B");

    const hostBridge: LanBridge = createLanBridge({
      store: host.store,
      hostTransportFactory: () => hub.hostTransport,
    });
    const bridgeA = createLanBridge({
      store: clientA.store,
      clientTransportFactory: () => hub.createClientTransport("player-a"),
    });
    const bridgeB = createLanBridge({
      store: clientB.store,
      clientTransportFactory: () => hub.createClientTransport("player-b"),
    });
    hostBridge.startHosting("memory://host");
    bridgeA.connectToHost({
      endpoint: "memory://a",
      roomCode: host.getState().roomCode,
      playerName: "Игрок A",
    });
    bridgeB.connectToHost({
      endpoint: "memory://b",
      roomCode: host.getState().roomCode,
      playerName: "Игрок B",
    });
    host.store.dispatch(action.startParty());

    const charA = host.getState().characters.find((c) => c.profileId === "player-a")!;
    const charB = host.getState().characters.find((c) => c.profileId === "player-b")!;
    host.store.dispatch(action.setLevel(charA.id, 7));
    host.store.dispatch(action.setBonus(charB.id, 4));
    host.store.dispatch(action.setRace(charA.id, "Эльф"));
    host.store.dispatch(action.setClass(charB.id, "Вор"));
    host.store.dispatch(action.startBattle(charA.id, 16));

    expect(clientA.getState().screen).toBe("battle");
    expect(clientB.getState().screen).toBe("battle");
    expect(clientA.getState().battle).not.toBeNull();
    expect(clientB.getState().battle).not.toBeNull();

    // Путь SettingsScreen: dispatch через LAN-мост хоста.
    hostBridge.dispatch(action.resetParty());

    for (const side of [host, clientA, clientB]) {
      const state = side.getState();
      expect(state.characters).toHaveLength(3);
      for (const c of state.characters) {
        expect(c.level).toBe(1);
        expect(c.bonus).toBe(0);
        expect(c.race).toBe("Человек");
        expect(c.cls).toBe("Без класса");
        expect(c.race2).toBeNull();
        expect(c.cls2).toBeNull();
        expect(c.halfBlood).toBe(false);
        expect(c.superMunchkin).toBe(false);
        expect(c.cursed).toBe(false);
      }
      expect(state.battle).toBeNull();
      expect(state.diceRoll).toBeNull();
      expect(state.events).toHaveLength(1);
      expect(state.events[0].label).toBe("Партия сброшена — начата новая игра");
    }
    for (const side of [clientA, clientB]) {
      expect(side.getState().screen).toBe("player");
      expect(side.getState().role).toBe("player");
      const own = side.getState().characters.find(
        (c) => c.profileId === side.getState().localPlayerId,
      )!;
      expect(side.getState().selectedProfileId).toBe(side.getState().localPlayerId);
      expect(side.getState().activeCharacterId).toBe(own.id);
    }
    expect(hostBridge.getSnapshot()).toMatchObject({ mode: "host", status: "connected" });
    expect(bridgeA.getSnapshot()).toMatchObject({ mode: "client", status: "connected" });
    expect(bridgeB.getSnapshot()).toMatchObject({ mode: "client", status: "connected" });
    expect(hub.getPeerIds()).toHaveLength(2);

    // После сброса правки (разрешённые интенты через UI-мост клиентов)
    // продолжают синхронизироваться без реконнекта.
    bridgeA.dispatch(action.setRace(charA.id, "Дварф"));
    bridgeB.dispatch(action.setRace(charB.id, "Орк"));
    expect(charOf(host.getState(), "player-a").race).toBe("Дварф");
    expect(charOf(host.getState(), "player-b").race).toBe("Орк");
    expect(charOf(clientA.getState(), "player-b").race).toBe("Орк");
    expect(charOf(clientB.getState(), "player-a").race).toBe("Дварф");
    expect(hub.getPeerIds()).toHaveLength(2);

    bridgeA.stop();
    bridgeB.stop();
    hostBridge.stop();
  });
});

describe("action.deleteParty", () => {
  it("полностью очищает активную партию и возвращает на home для обеих ролей", () => {
    for (const role of ["admin", "player"] as const) {
      const state = { ...makeAdventuringState(), role };
      const next = reduce(state, action.deleteParty(), makeDeps());

      expect(next).not.toBe(state);
      expect(next.roomCode).toBe("");
      expect(next.partyStarted).toBe(false);
      expect(next.characters).toEqual([]);
      expect(next.activeCharacterId).toBe("");
      expect(next.localPlayerId).toBe(state.localPlayerId);
      expect(next.battle).toBeNull();
      expect(next.curseAcks).toEqual([]);
      expect(next.events).toEqual([]);
      expect(next.diceValue).toBeNull();
      expect(next.timerRunning).toBe(false);
      expect(next.timerLeft).toBe(state.settings.turnSeconds);
      expect(next.modal).toEqual({ kind: "none" });
      expect(next.screen).toBe("home");
      expect(next.toast).toBe("Партия удалена");

      // История, профили и личность устройства переживают удаление партии без новой записи.
      expect(next.history).toEqual(state.history);
      expect(next.lastUsedName).toBe(state.lastUsedName);
      expect(next.selectedProfileId).toBe("");
      expect(next.settings).toEqual(state.settings);
      expect(next.profiles).toEqual(state.profiles);
      expect(next.toast).toBe("Партия удалена");
    }
  });
});
