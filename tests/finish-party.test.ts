import { describe, expect, it, vi } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import type { GameState } from "../src/model/types";
import {
  MemoryLanHub,
  createLanBridge,
  type BridgeStore,
  type LanBridge,
} from "../src/net";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5,
    newId: () => `id-${++n}`,
  };
}

function setupParty(): { state: GameState; deps: ReducerDeps; hostId: string; guestId: string } {
  const deps = makeDeps();
  let state = createInitialState(1_000);
  state = reduce(state, action.createRoom("Хост"), deps);
  state = reduce(state, action.addParticipant("Гость"), deps);
  state = reduce(state, action.startParty(), deps);
  const hostId = state.characters[0].id;
  const guestId = state.characters[1].id;
  return { state, deps, hostId, guestId };
}

interface TestStore extends BridgeStore {
  listenersCount(): number;
}
function createTestStore(initial: GameState, deps: ReducerDeps): TestStore {
  let state = initial;
  const listeners = new Set<() => void>();
  const commit = (next: GameState): void => {
    if (next === state) return;
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    getState: () => state,
    dispatch: (act) => commit(reduce(state, act, deps)),
    applyUpdater: (updater) => commit(updater(state)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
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
      profiles: [],
      history: {},
      toast: "",
      roomCode: "",
      adminIndex: 0,
      settings: createInitialState(1_000).settings,
      diceRoll: null,
      timerRunning: false,
      timerLeft: 90,
      statsTab: "party",
      profileTab: "main",
      rulesQuery: "",
    } as GameState,
    deps,
  );
}

describe("monsters-discarded battle outcome", () => {
  it("closes battle, does not change levels/bonus/cursed, writes journal and counts as other outcome", () => {
    const { state: s0, deps, hostId, guestId } = setupParty();
    let s = s0;
    s = reduce(s, action.toggleCurse(hostId), deps);
    s = reduce(s, action.startBattle(hostId, 16), deps);
    s = reduce(s, action.addHelper(guestId), deps);
    s = reduce(s, action.battleMod("heroBonus", 3), deps);
    const heroBefore = s.characters.find((c) => c.id === hostId)!;
    const helperBefore = s.characters.find((c) => c.id === guestId)!;
    const levelBefore = heroBefore.level;
    const bonusBefore = heroBefore.bonus;
    const cursedBefore = heroBefore.cursed;
    const helperCursedBefore = helperBefore.cursed;

    s = reduce(s, action.finishBattle("monsters-discarded"), deps);

    expect(s.battle).toBeNull();
    expect(s.modal).toEqual({ kind: "none" });
    const hero = s.characters.find((c) => c.id === hostId)!;
    const helper = s.characters.find((c) => c.id === guestId)!;
    expect(hero.level).toBe(levelBefore);
    expect(hero.bonus).toBe(bonusBefore);
    expect(hero.cursed).toBe(cursedBefore);
    expect(helper.cursed).toBe(helperCursedBefore);
    expect(hero.fights).toBe(1);
    expect(hero.wins).toBe(0);
    expect(hero.losses).toBe(0);
    expect(hero.escapes).toBe(0);
    expect(hero.otherOutcomes).toBe(1);
    expect(helper.assists).toBe(1);
    expect(s.events.some((e) => e.label.includes("монстры скинуты"))).toBe(true);
    expect(s.screen).toBe("admin");
  });

  it("LAN: monsters-discarded returns clients from battle to table", async () => {
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const hostStore = makeHostStore(deps);
    const clientStore = makeClientStore("player-a", "Игрок A", deps);
    const hostBridge = createLanBridge({ store: hostStore, hostTransportFactory: () => hub.hostTransport });
    const clientBridge = createLanBridge({
      store: clientStore,
      clientTransportFactory: () => hub.createClientTransport("player-a"),
      heartbeatIntervalMs: 10,
      heartbeatTimeoutMs: 60,
      reconnectBaseDelayMs: 10,
      reconnectMaxDelayMs: 20,
    });
    hostBridge.startHosting("memory://host");
    clientBridge.connectToHost({ endpoint: "memory://a", roomCode: hostStore.getState().roomCode, playerName: "Игрок A" });
    hostStore.dispatch(action.startParty());
    const hostChar = hostStore.getState().characters[0];
    hostStore.dispatch(action.startBattle(hostChar.id, 12));
    await vi.waitFor(() => expect(clientStore.getState().screen).toBe("battle"));

    hostStore.dispatch(action.finishBattle("monsters-discarded"));

    await vi.waitFor(() => expect(clientStore.getState().battle).toBeNull());
    expect(clientStore.getState().screen).toBe("player");
    expect(hostStore.getState().events.some((e) => e.label.includes("монстры скинуты"))).toBe(true);

    clientBridge.stop();
    hostBridge.stop();
  });
});

describe("finish party / win level", () => {
  it("reaching winLevel opens finish-party modal with suggested winner; cancel keeps party active", () => {
    const { state: s0, deps, hostId } = setupParty();
    let s = reduce(s0, action.setWinLevel(10), deps);
    s = reduce(s, action.setLevel(hostId, 9), deps);
    expect(s.modal.kind).toBe("none");

    s = reduce(s, action.stepLevel(hostId, 1), deps);
    expect(s.modal).toEqual({ kind: "finish-party", suggestedWinnerIds: [hostId], triggeredByWinLevel: true });
    expect(s.partyStarted).toBe(true);
    expect(s.characters.length).toBe(2);

    s = reduce(s, action.closeModal(), deps);
    expect(s.modal.kind).toBe("none");
    expect(s.partyStarted).toBe(true);
    expect(s.characters.length).toBe(2);
    expect(s.roomCode).not.toBe("");
  });

  it("does not reopen when already above winLevel or when lowering", () => {
    const { state: s0, deps, hostId } = setupParty();
    let s = reduce(s0, action.setWinLevel(10), deps);
    s = reduce(s, action.setLevel(hostId, 10), deps);
    expect(s.modal.kind).toBe("finish-party");
    s = reduce(s, action.closeModal(), deps);

    s = reduce(s, action.stepLevel(hostId, 1), deps);
    expect(s.modal.kind).toBe("none");

    s = reduce(s, action.stepLevel(hostId, -2), deps);
    expect(s.modal.kind).toBe("none");

    s = reduce(s, action.stepLevel(hostId, 1), deps);
    expect(s.modal.kind).toBe("finish-party");
  });

  it("finishParty archives party, increments winners profile wins, clears active party and shows summary", () => {
    const { state: s0, deps, hostId, guestId } = setupParty();
    let s = s0;
    s = reduce(s, action.setLevel(hostId, 10), deps);
    s = reduce(s, action.setLevel(guestId, 7), deps);
    s = reduce(s, action.closeModal(), deps);
    const roomCode = s.roomCode;
    const hostProfileId = s.characters.find((c) => c.id === hostId)!.profileId;
    const guestProfileId = s.characters.find((c) => c.id === guestId)!.profileId;

    s = reduce(s, action.finishParty([hostId]), deps);

    expect(s.partyStarted).toBe(false);
    expect(s.characters).toEqual([]);
    expect(s.battle).toBeNull();
    expect(s.roomCode).toBe("");
    expect(s.screen).toBe("home");
    expect(s.modal.kind).toBe("party-finished");
    if (s.modal.kind === "party-finished") {
      expect(s.modal.winnerNames).toEqual(["Хост"]);
      expect(s.modal.roomSummary.roomCode).toBe(roomCode);
      expect(s.modal.roomSummary.participants).toBe(2);
    }
    const hostHistory = s.history[hostProfileId] ?? [];
    const guestHistory = s.history[guestProfileId] ?? [];
    expect(hostHistory).toHaveLength(1);
    expect(guestHistory).toHaveLength(1);
    expect(hostHistory[0].winner).toBe(true);
    expect(guestHistory[0].winner).toBe(false);
    expect(hostHistory[0].winnerNames).toEqual(["Хост"]);
    const hostProfile = s.profiles.find((p) => p.id === hostProfileId);
    const guestProfile = s.profiles.find((p) => p.id === guestProfileId);
    expect(hostProfile?.wins).toBe(1);
    expect(hostProfile?.plays).toBe(1);
    expect(guestProfile?.wins ?? 0).toBe(0);
    expect(guestProfile?.plays).toBe(1);
  });

  it("supports joint winners and increments wins for both", () => {
    const { state: s0, deps, hostId, guestId } = setupParty();
    let s = s0;
    const hostProfileId = s.characters.find((c) => c.id === hostId)!.profileId;
    const guestProfileId = s.characters.find((c) => c.id === guestId)!.profileId;
    s = reduce(s, action.finishParty([hostId, guestId]), deps);

    expect(s.modal.kind).toBe("party-finished");
    if (s.modal.kind === "party-finished") {
      expect(s.modal.winnerNames).toEqual(["Хост", "Гость"]);
    }
    expect(s.profiles.find((p) => p.id === hostProfileId)?.wins).toBe(1);
    expect(s.profiles.find((p) => p.id === guestProfileId)?.wins).toBe(1);
    expect((s.history[hostProfileId] ?? [])[0].winner).toBe(true);
    expect((s.history[guestProfileId] ?? [])[0].winner).toBe(true);
  });

  it("LAN: host finishParty archives on clients, sends them home, and they do not reconnect", async () => {
    const deps = makeDeps();
    const hub = new MemoryLanHub();
    const hostStore = makeHostStore(deps);
    const storeA = makeClientStore("player-a", "Игрок A", deps);
    const storeB = makeClientStore("player-b", "Игрок B", deps);
    const hostBridge = createLanBridge({
      store: hostStore,
      hostTransportFactory: () => hub.hostTransport,
      roomClosedFlushDelayMs: 20,
    });
    const timings = { heartbeatIntervalMs: 10, heartbeatTimeoutMs: 60, reconnectBaseDelayMs: 10, reconnectMaxDelayMs: 20 };
    const bridgeA = createLanBridge({ store: storeA, clientTransportFactory: () => hub.createClientTransport("player-a"), ...timings });
    const bridgeB = createLanBridge({ store: storeB, clientTransportFactory: () => hub.createClientTransport("player-b"), ...timings });

    hostBridge.startHosting("memory://host");
    bridgeA.connectToHost({ endpoint: "memory://a", roomCode: hostStore.getState().roomCode, playerName: "Игрок A" });
    bridgeB.connectToHost({ endpoint: "memory://b", roomCode: hostStore.getState().roomCode, playerName: "Игрок B" });
    hostStore.dispatch(action.startParty());

    const winnerChar = hostStore.getState().characters.find((c) => c.profileId === "player-a")!;
    hostBridge.dispatch(action.finishParty([winnerChar.id]));

    await vi.waitFor(() => {
      expect(hostStore.getState().screen).toBe("home");
      expect(storeA.getState().screen).toBe("home");
      expect(storeB.getState().screen).toBe("home");
    });

    for (const st of [hostStore.getState(), storeA.getState(), storeB.getState()]) {
      expect(st.roomCode).toBe("");
      expect(st.characters).toHaveLength(0);
      expect(st.partyStarted).toBe(false);
      expect(st.modal.kind).toBe("party-finished");
      if (st.modal.kind === "party-finished") {
        expect(st.modal.winnerNames).toEqual(["Игрок A"]);
      }
    }

    // Party archived locally on clients too.
    expect((storeA.getState().history["player-a"] ?? []).length).toBe(1);
    expect((storeA.getState().history["player-a"] ?? [])[0].winner).toBe(true);
    expect((storeB.getState().history["player-a"] ?? []).length).toBe(1);
    expect((storeB.getState().history["player-a"] ?? [])[0].winner).toBe(true);
    expect((hostStore.getState().history["player-a"] ?? [])[0].winner).toBe(true);

    expect(bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(bridgeB.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(hub.getPeerIds()).toHaveLength(0);

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(hub.getPeerIds()).toHaveLength(0);
    expect(bridgeA.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });
    expect(bridgeB.getSnapshot()).toMatchObject({ mode: "offline", status: "idle" });

    bridgeA.stop();
    bridgeB.stop();
    hostBridge.stop();
  });
});

