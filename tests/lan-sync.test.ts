// Интеграция LAN-ядра: MemoryLanHub + реальный редьюсер + хост/клиентские сессии.
import { describe, expect, it, vi } from "vitest";
import { action, reduce, type ReducerDeps } from "../src/model/reducer";
import { createInitialState } from "../src/model/state";
import type { GameState } from "../src/model/types";
import {
  LAN_PROTOCOL_VERSION,
  MemoryLanHub,
  applyRoomSnapshot,
  createClientSession,
  createHostSession,
  encodeLanMessage,
  extractRoomSnapshot,
  parseHostMessage,
  type ClientSession,
  type ClientSessionOptions,
  type HostCommand,
  type HostSession,
  type LanErrorCode,
  type LanStatus,
  type MemoryClientTransport,
  type RoomSnapshot,
} from "../src/net";

function makeDeps(): ReducerDeps {
  let n = 0;
  return {
    now: () => 1_000,
    random: () => 0.5, // d6 = 4
    newId: () => `id-${++n}`,
  };
}

interface Harness {
  hub: MemoryLanHub;
  host: HostSession;
  roomCode: string;
  getState(): GameState;
  dispatch(command: HostCommand): void;
}

function makeHost(): Harness {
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
  return { hub, host, roomCode: state.roomCode, getState: () => state, dispatch };
}

interface ClientHarness {
  transport: MemoryClientTransport;
  session: ClientSession;
  errors: LanErrorCode[];
  statuses: LanStatus[];
  snapshots: RoomSnapshot[];
  getState(): GameState;
  getStatus(): LanStatus;
  setScreen(screen: GameState["screen"]): void;
}

type ClientTimingOptions = Partial<
  Pick<
    ClientSessionOptions,
    | "heartbeatIntervalMs"
    | "heartbeatTimeoutMs"
    | "reconnectBaseDelayMs"
    | "reconnectMaxDelayMs"
    | "autoReconnect"
    | "onRoomClosed"
  >
>;

function makeClient(
  hub: MemoryLanHub,
  roomCode: string,
  playerId: string,
  name: string,
  options: ClientTimingOptions = {},
): ClientHarness {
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
  const snapshots: RoomSnapshot[] = [];

  const session = createClientSession({
    transport,
    roomCode,
    playerId,
    playerName: name,
    onSnapshot: (snapshot) => {
      snapshots.push(snapshot);
      state = applyRoomSnapshot(state, snapshot);
    },
    onError: (code) => errors.push(code),
    onStatusChange: (status) => statuses.push(status),
    ...options,
  });
  session.connect();

  return {
    transport,
    session,
    errors,
    statuses,
    snapshots,
    getState: () => state,
    getStatus: () => session.getStatus(),
    setScreen: (screen) => {
      state = { ...state, screen };
    },
  };
}

function errorCodes(raws: string[]): LanErrorCode[] {
  return raws.flatMap((raw) => {
    const msg = parseHostMessage(raw);
    return msg?.type === "error" ? [msg.code] : [];
  });
}

function charOf(state: GameState, profileId: string) {
  return state.characters.find((c) => c.profileId === profileId)!;
}

describe("LAN: протокол и ошибки", () => {
  it("битый JSON, неверная версия и чужой код комнаты не роняют хоста и клиента", () => {
    const h = makeHost();
    const raw = h.hub.createClientTransport("raw");
    const replies: string[] = [];
    raw.onMessage((message) => replies.push(message));
    raw.connect();

    raw.send("{это не JSON");
    raw.send(JSON.stringify({ v: 99, type: "hello", roomCode: h.roomCode, playerId: "x", playerName: "X" }));
    expect(errorCodes(replies)).toEqual(["INVALID_MESSAGE", "PROTOCOL_MISMATCH"]);
    expect(h.getState().characters).toHaveLength(1);

    const wrong = makeClient(h.hub, "NOPE1", "player-wrong", "Гость");
    expect(wrong.errors).toContain("WRONG_ROOM_CODE");
    expect(wrong.getStatus()).toBe("disconnected");
    expect(h.host.getConnectedPeerIds()).toHaveLength(0);
    expect(h.getState().characters).toHaveLength(1);

    const good = makeClient(h.hub, h.roomCode, "player-good", "Игрок");
    h.hub.deliverToPeer(good.transport.peerId!, "{опять битый JSON");
    expect(good.errors).toContain("INVALID_MESSAGE");
    expect(good.getStatus()).toBe("connected");
    expect(h.host.getConnectedPeerIds()).toEqual(["player-good"]);
  });

  it("хост не создаёт персонажа для клиента с пустым playerId", () => {
    const h = makeHost();
    const anonymous = makeClient(h.hub, h.roomCode, "", "Аноним");

    expect(anonymous.errors).toContain("FORBIDDEN");
    expect(h.getState().characters).toHaveLength(1);
    expect(h.getState().characters.map((c) => c.profileId)).not.toContain("");
    expect(h.host.getConnectedPeerIds()).toHaveLength(0);
  });

  it("клиент игнорирует устаревшие снимки", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const seen = a.snapshots.length;
    const latest = a.session.getLastRevision();
    const stale = extractRoomSnapshot(h.getState(), latest - 1);
    h.hub.deliverToPeer(a.transport.peerId!, encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "snapshot", snapshot: stale }));
    expect(a.snapshots).toHaveLength(seen);
    expect(a.session.getLastRevision()).toBe(latest);
  });
});

describe("LAN: подключение и старт партии", () => {
  it("новый игрок появляется у хоста, а старт партии переводит клиента lobby → player", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");

    expect(h.getState().characters.map((c) => c.profileId)).toContain("player-a");
    expect(charOf(h.getState(), "player-a").name).toBe("Игрок A");
    // Подключение клиента не переключает роль и экран хоста.
    expect(h.getState().role).toBe("admin");
    expect(h.getState().screen).toBe("lobby");
    expect(h.host.getConnectedPeerIds()).toEqual(["player-a"]);
    expect(a.statuses).toContain("connected");
    expect(a.getState().screen).toBe("lobby");
    expect(a.getState().partyStarted).toBe(false);
    expect(a.getState().role).toBe("player");
    expect(a.getState().activeCharacterId).toBe(charOf(a.getState(), "player-a").id);

    h.dispatch(action.startParty());
    h.host.broadcastState();

    expect(a.getState().partyStarted).toBe(true);
    expect(a.getState().screen).toBe("player");
    expect(a.session.getLastRevision()).toBeGreaterThan(1);
  });

  it("снимок не затирает локальные поля и не выбрасывает клиента со stats/rules/settings", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    const snapshot = extractRoomSnapshot(h.getState(), 99);
    const local = a.getState();
    local.statsTab = "all";
    local.rulesQuery = "кубик";
    local.screen = "stats";
    const next = applyRoomSnapshot(local, snapshot);

    expect(next.localPlayerId).toBe("player-a");
    expect(next.lastUsedName).toBe("Игрок A");
    expect(next.history).toEqual(local.history);
    expect(next.role).toBe("player");
    expect(next.selectedProfileId).toBe("player-a");
    expect(next.statsTab).toBe("all");
    expect(next.rulesQuery).toBe("кубик");
    expect(next.screen).toBe("stats");
    expect(next.activeCharacterId).toBe(snapshot.characters.find((c) => c.profileId === "player-a")!.id);
    expect(local.screen).toBe("stats");
    expect(next.characters).not.toBe(snapshot.characters);
  });
});

describe("LAN: права игрока", () => {
  it("разрешённые правки применяются у всех, чужие и боевые отклоняются с FORBIDDEN", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    const charA = charOf(h.getState(), "player-a");
    const hostChar = h.getState().characters[0];

    a.session.sendIntent({ type: "setGender", charId: charA.id, gender: "Женский" });
    a.session.sendIntent({ type: "setRace", charId: charA.id, value: "Дварф" });
    a.session.sendIntent({ type: "toggleHalfBlood", charId: charA.id });
    a.session.sendIntent({ type: "setRace2", charId: charA.id, value: "Эльф" });
    a.session.sendIntent({ type: "setClass", charId: charA.id, value: "Вор" });
    a.session.sendIntent({ type: "toggleSuperMunchkin", charId: charA.id });
    a.session.sendIntent({ type: "setClass2", charId: charA.id, value: "Волшебник" });

    const updated = charOf(h.getState(), "player-a");
    expect(updated.gender).toBe("Женский");
    expect(updated.race).toBe("Дварф");
    expect(updated.halfBlood).toBe(true);
    expect(updated.race2).toBe("Эльф");
    expect(updated.cls).toBe("Вор");
    expect(updated.superMunchkin).toBe(true);
    expect(updated.cls2).toBe("Волшебник");
    // Собственный экран клиента получает тот же снимок, а изменения попадают в журнал.
    const own = charOf(a.getState(), "player-a");
    expect(own.gender).toBe("Женский");
    expect(own.race).toBe("Дварф");
    expect(own.race2).toBe("Эльф");
    expect(own.cls).toBe("Вор");
    expect(own.cls2).toBe("Волшебник");
    const labels = a.getState().events.map((event) => event.label);
    expect(labels).toContain("Игрок A: пол Мужской → Женский");
    expect(labels).toContain("Игрок A: раса Человек → Дварф");
    expect(labels).toContain("Игрок A: Полукровка включена");
    expect(labels).toContain("Игрок A: вторая раса → Эльф");
    expect(labels).toContain("Игрок A: класс Без класса → Вор");
    expect(labels).toContain("Игрок A: Суперманчкин включён");
    expect(labels).toContain("Игрок A: второй класс → Волшебник");
    expect(charOf(b.getState(), "player-a").race).toBe("Дварф");

    const before = JSON.stringify(h.getState());
    a.session.sendIntent({ type: "setRace", charId: hostChar.id, value: "Орк" });
    expect(a.errors).toContain("FORBIDDEN");
    expect(JSON.stringify(h.getState())).toBe(before);

    a.transport.send(
      JSON.stringify({ v: 1, type: "intent", playerId: "player-a", intent: { type: "setLevel", charId: charA.id, value: 9 } }),
    );
    a.transport.send(
      JSON.stringify({ v: 1, type: "intent", playerId: "player-a", intent: { type: "setBonus", charId: charA.id, value: 5 } }),
    );
    expect(a.errors.filter((code) => code === "INVALID_MESSAGE")).toHaveLength(2);
    expect(charOf(h.getState(), "player-a").level).toBe(1);
    expect(charOf(h.getState(), "player-a").bonus).toBe(0);

    a.transport.send(
      JSON.stringify({ v: 1, type: "intent", playerId: "player-b", intent: { type: "setRace", charId: charA.id, value: "Орк" } }),
    );
    expect(JSON.stringify(h.getState())).toBe(before);
    expect(charOf(h.getState(), "player-a").race).toBe("Дварф");

    h.dispatch(action.startBattle(charA.id, 16));
    h.host.broadcastState();
    const inBattle = JSON.stringify(h.getState());
    a.session.sendIntent({ type: "setRace", charId: charA.id, value: "Орк" });
    a.session.sendIntent({ type: "setClass", charId: charA.id, value: "Воин" });
    expect(JSON.stringify(h.getState())).toBe(inBattle);
  });
});

describe("LAN: бой, проклятие и кубик", () => {
  it("клиент подтверждает своё owner-проклятие, а d6 синхронизируется у всех", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    const charA = charOf(h.getState(), "player-a");
    h.dispatch(action.toggleCurse(charA.id));
    h.dispatch(action.startBattle(charA.id, 16));
    h.host.broadcastState();

    expect(a.getState().battle?.heroId).toBe(charA.id);
    expect(a.getState().modal.kind).toBe("curse-alert");
    expect(b.getState().modal.kind).toBe("none");

    const ownAck = a.getState().curseAcks.find(
      (ack) => ack.audience === "owner" && ack.ownerProfileId === "player-a" && !ack.acknowledged,
    );
    expect(ownAck).toBeTruthy();
    a.session.sendIntent({ type: "ackCurse", ackId: ownAck!.id });
    expect(h.getState().curseAcks.find((ack) => ack.id === ownAck!.id)?.acknowledged).toBe(true);
    expect(a.getState().modal.kind).toBe("none");

    const adminAck = h.getState().curseAcks.find((ack) => ack.audience === "admin" && !ack.acknowledged)!;
    a.session.sendIntent({ type: "ackCurse", ackId: adminAck.id });
    expect(a.errors).toContain("FORBIDDEN");
    expect(h.getState().curseAcks.find((ack) => ack.id === adminAck.id)?.acknowledged).toBe(false);

    a.session.sendIntent({ type: "rollDice" });
    expect(h.getState().diceValue).toBe(4);
    expect(a.getState().diceValue).toBe(4);
    expect(b.getState().diceValue).toBe(4);
  });

  it("клиент бросает d6 и его закрытие убирает показ у всех, а журнал сохраняется", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    a.session.sendIntent({ type: "rollDice" });
    const roll = h.getState().diceRoll;
    expect(roll).not.toBeNull();
    expect(roll?.value).toBe(4);
    expect(roll?.rollerId).toBe("player-a");
    expect(a.getState().diceRoll?.id).toBe(roll?.id);
    expect(b.getState().diceRoll?.id).toBe(roll?.id);
    const diceEvents = h.getState().events.filter((event) => event.kind === "dice");
    expect(diceEvents).toHaveLength(1);

    a.session.sendIntent({ type: "dismissDice", rollId: roll!.id });
    expect(h.getState().diceRoll).toBeNull();
    expect(a.getState().diceRoll).toBeNull();
    expect(b.getState().diceRoll).toBeNull();
    // Закрытие оверлея не удаляет запись о броске из журнала.
    expect(h.getState().events.filter((event) => event.kind === "dice")).toEqual(diceEvents);
  });

  it("хост бросает d6 и закрывает показ у всех клиентов", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    h.dispatch(action.rollDice());
    h.host.broadcastState();
    const roll = h.getState().diceRoll;
    expect(roll?.rollerId).toBe(h.getState().localPlayerId);
    expect(a.getState().diceRoll?.id).toBe(roll?.id);
    expect(b.getState().diceRoll?.id).toBe(roll?.id);

    h.dispatch(action.dismissDice(roll!.id));
    h.host.broadcastState();
    expect(h.getState().diceRoll).toBeNull();
    expect(a.getState().diceRoll).toBeNull();
    expect(b.getState().diceRoll).toBeNull();
    expect(a.getState().events.some((event) => event.kind === "dice")).toBe(true);
  });

  it("чужой клиент не может закрыть бросок другого игрока", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    a.session.sendIntent({ type: "rollDice" });
    const roll = h.getState().diceRoll!;
    b.session.sendIntent({ type: "dismissDice", rollId: roll.id });

    expect(b.errors).toContain("FORBIDDEN");
    expect(h.getState().diceRoll?.id).toBe(roll.id);
    expect(a.getState().diceRoll?.id).toBe(roll.id);
  });
});

describe("LAN: переподключение", () => {
  it("тот же playerId не создаёт дубликат и получает свежий снимок", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    const charA = charOf(h.getState(), "player-a");
    const count = h.getState().characters.length;

    a.transport.close();
    expect(a.getStatus()).toBe("disconnected");
    expect(h.host.getConnectedPeerIds()).toHaveLength(0);

    h.dispatch(action.setLevel(charA.id, 5));
    h.host.broadcastState();
    expect(charOf(a.getState(), "player-a").level).toBe(1);

    a.session.connect();
    expect(h.getState().characters).toHaveLength(count);
    expect(charOf(h.getState(), "player-a").id).toBe(charA.id);
    expect(charOf(h.getState(), "player-a").level).toBe(5);
    expect(charOf(a.getState(), "player-a").level).toBe(5);
    expect(a.getStatus()).toBe("connected");
  });
});

describe("LAN: регрессии устойчивости связи (Task 061)", () => {
  it("отказ отправки одному пиру не мешает остальным получить snapshot", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    const originalSendTo = h.hub.hostTransport.sendTo.bind(h.hub.hostTransport);
    const failedPeer = a.transport.peerId!;
    let failedOnce = false;
    const sendSpy = vi.spyOn(h.hub.hostTransport, "sendTo").mockImplementation((peerId, raw) => {
      if (peerId === failedPeer && !failedOnce) {
        failedOnce = true;
        throw new Error("сокет мёртв");
      }
      originalSendTo(peerId, raw);
    });
    const disconnectSpy = vi.spyOn(h.hub.hostTransport, "disconnect");

    const hostCharId = h.getState().characters[0].id;
    const snapshotsBefore = b.snapshots.length;
    h.dispatch(action.setLevel(hostCharId, 6));
    h.host.broadcastState();

    expect(failedOnce).toBe(true);
    expect(disconnectSpy).toHaveBeenCalledWith(failedPeer);
    expect(b.snapshots.length).toBe(snapshotsBefore + 1);
    expect(b.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(6);
    expect(h.host.getConnectedPeerIds()).toEqual(["player-b"]);

    sendSpy.mockRestore();
    disconnectSpy.mockRestore();
    a.session.stop();
    b.session.stop();
  });

  it("ping с устаревшим lastRev сразу вызывает snapshot и догоняет клиента", () => {
    const h = makeHost();
    const rawTransport = h.hub.createClientTransport("raw-peer");
    const received: string[] = [];
    rawTransport.onMessage((raw) => received.push(raw));
    rawTransport.connect();
    rawTransport.send(
      encodeLanMessage({
        v: LAN_PROTOCOL_VERSION,
        type: "hello",
        roomCode: h.roomCode,
        playerId: "raw-peer",
        playerName: "Сырой",
      }),
    );
    received.length = 0;

    const hostCharId = h.getState().characters[0].id;
    const staleRev = h.host.getRevision();
    h.dispatch(action.setLevel(hostCharId, 7));
    h.host.broadcastState();
    received.length = 0;

    rawTransport.send(
      encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "ping", ts: 777, lastRev: staleRev }),
    );
    const replies = received
      .map((raw) => parseHostMessage(raw))
      .filter((msg): msg is NonNullable<typeof msg> => msg !== null);
    expect(replies).toHaveLength(2);
    expect(replies[0]).toMatchObject({ type: "pong", rev: h.host.getRevision(), ts: 777 });
    expect(replies[1]?.type).toBe("snapshot");
    const snap = replies[1]?.type === "snapshot" ? replies[1].snapshot : null;
    expect(snap?.rev).toBe(h.host.getRevision());
    expect(snap?.characters.find((c) => c.id === hostCharId)?.level).toBe(7);

    // Актуальный lastRev: только pong, без лишнего snapshot.
    received.length = 0;
    rawTransport.send(
      encodeLanMessage({
        v: LAN_PROTOCOL_VERSION,
        type: "ping",
        ts: 778,
        lastRev: h.host.getRevision(),
      }),
    );
    const freshReplies = received.map((raw) => parseHostMessage(raw));
    expect(freshReplies).toHaveLength(1);
    expect(freshReplies[0]).toMatchObject({ type: "pong", rev: h.host.getRevision(), ts: 778 });

    // Реальный клиент, пропустивший broadcast, догоняется по ping со старым lastRev.
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const clientStaleRev = a.session.getLastRevision();
    const originalSendTo = h.hub.hostTransport.sendTo.bind(h.hub.hostTransport);
    let dropSnapshots = true;
    const sendSpy = vi.spyOn(h.hub.hostTransport, "sendTo").mockImplementation((peerId, raw) => {
      if (dropSnapshots && peerId === a.transport.peerId) return;
      originalSendTo(peerId, raw);
    });
    h.dispatch(action.setLevel(hostCharId, 8));
    h.host.broadcastState();
    expect(a.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(7);
    dropSnapshots = false;

    a.transport.send(
      encodeLanMessage({
        v: LAN_PROTOCOL_VERSION,
        type: "ping",
        ts: 900,
        lastRev: clientStaleRev,
      }),
    );
    expect(a.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(8);
    expect(a.session.getLastRevision()).toBe(h.host.getRevision());

    sendSpy.mockRestore();
    a.session.stop();
  });

  it("отсутствие пакетов дольше таймаута переводит в reconnecting и восстанавливает синхронизацию", async () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A", {
      heartbeatIntervalMs: 15,
      heartbeatTimeoutMs: 40,
      reconnectBaseDelayMs: 80,
      reconnectMaxDelayMs: 120,
    });
    h.dispatch(action.startParty());
    h.host.broadcastState();
    expect(a.getStatus()).toBe("connected");

    const originalSendTo = h.hub.hostTransport.sendTo.bind(h.hub.hostTransport);
    let blackout = true;
    const sendSpy = vi.spyOn(h.hub.hostTransport, "sendTo").mockImplementation((peerId, raw) => {
      if (blackout && peerId === a.transport.peerId) return;
      originalSendTo(peerId, raw);
    });

    const hostCharId = h.getState().characters[0].id;
    h.dispatch(action.setLevel(hostCharId, 8));
    h.host.broadcastState();

    await vi.waitFor(() => expect(a.getStatus()).toBe("reconnecting"), {
      timeout: 1_000,
      interval: 5,
    });
    expect(a.statuses).toContain("reconnecting");
    expect(a.transport.isOpen).toBe(false);
    expect(a.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(1);

    blackout = false;
    await vi.waitFor(() => expect(a.getStatus()).toBe("connected"), {
      timeout: 2_000,
      interval: 5,
    });
    expect(a.getState().characters.find((c) => c.id === hostCharId)?.level).toBe(8);
    expect(a.session.getLastRevision()).toBe(h.host.getRevision());
    expect(a.statuses.lastIndexOf("connected")).toBeGreaterThan(
      a.statuses.indexOf("reconnecting"),
    );

    sendSpy.mockRestore();
    a.session.stop();
  });

  it("новый бой один раз переводит клиентов на battle, обновления того же боя не возвращают их с других экранов, а конец боя возвращает на стол", () => {
    const h = makeHost();
    const a = makeClient(h.hub, h.roomCode, "player-a", "Игрок A");
    const b = makeClient(h.hub, h.roomCode, "player-b", "Игрок B");
    h.dispatch(action.startParty());
    h.host.broadcastState();

    // Клиенты не на экране боя: его ещё нет.
    a.setScreen("character");
    b.setScreen("journal");

    const charA = charOf(h.getState(), "player-a");
    h.dispatch(action.startBattle(charA.id, 5));
    h.host.broadcastState();

    expect(a.getState().screen).toBe("battle");
    expect(b.getState().screen).toBe("battle");
    const battleId = h.getState().battle!.id;

    // Обновления того же боя не должны перебрасывать игрока обратно.
    a.setScreen("rules");
    h.dispatch(action.addMonster(3));
    h.host.broadcastState();
    expect(h.getState().battle!.id).toBe(battleId);
    expect(a.getState().screen).toBe("rules");
    expect(a.getState().battle!.monsters).toHaveLength(2);
    expect(b.getState().screen).toBe("battle");

    // Завершение боя: оставшийся на battle возвращается на стол, rules не трогаем.
    h.dispatch(action.finishBattle("win"));
    h.host.broadcastState();
    expect(b.getState().battle).toBeNull();
    expect(b.getState().screen).toBe("player");
    expect(a.getState().screen).toBe("rules");

    a.session.stop();
    b.session.stop();
  });
});
