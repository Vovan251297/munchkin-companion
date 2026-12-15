// Авторитативный хост комнаты: единственный источник истины для домена.
// Клиентские интенты проверяются здесь до любого изменения состояния.
import { action, defaultDeps, type ReducerDeps } from "../model/reducer";
import { battleKey, cloneState, isBattleParticipant, isThief, makeChar } from "../model/state";
import type { Action, GameState } from "../model/types";
import {
  LAN_PROTOCOL_VERSION,
  encodeLanMessage,
  extractRoomSnapshot,
  parseClientMessage,
  readLanVersion,
  type ClientMessage,
  type LanErrorCode,
  type PlayerIntent,
  type RoomClosedReason,
  type RoomSnapshot,
} from "./protocol";
import type { LanHostTransport } from "./transport";

/**
 * Обычный Action меняет домен через редьюсер. Функция-команда нужна только
 * для подключения клиента: добавить участника с заданным playerId нельзя ни
 * одним существующим экшеном, не переключив роль/экран хоста.
 */
export type HostStateUpdater = (state: GameState) => GameState;
export type HostCommand = Action | HostStateUpdater;

export interface HostSessionOptions {
  transport: LanHostTransport;
  getState: () => GameState;
  dispatch: (command: HostCommand) => void;
  deps?: ReducerDeps;
}

export interface HostSession {
  broadcastState(): void;
  /** Сообщает всем подключённым клиентам, что комната закрыта хостом. */
  closeRoom(
    reason?: RoomClosedReason,
    payload?: { winnerIds?: string[]; winnerNames?: string[] },
  ): void;
  getConnectedPeerIds(): string[];
  getRevision(): number;
  stop(): void;
}

/** Проверка прав обычного игрока и преобразование интента в доменный экшен. */
function mapIntent(intent: PlayerIntent, playerId: string, state: GameState): Action | null {
  if (intent.type === "rollDice") return action.rollDice(playerId);

  if (intent.type === "dismissDice") {
    // Закрыть общий показ может только автор активного броска.
    const roll = state.diceRoll;
    if (!roll || roll.id !== intent.rollId || roll.rollerId !== playerId) return null;
    return action.dismissDice(intent.rollId);
  }

  if (intent.type === "ackCurse") {
    if (!state.battle) return null;
    const ack = state.curseAcks.find((item) => item.id === intent.ackId);
    if (!ack || ack.acknowledged || ack.audience !== "owner") return null;
    if (ack.ownerProfileId !== playerId || ack.battleKey !== battleKey(state.battle)) return null;
    return action.ackCurse(intent.ackId);
  }

  if (intent.type === "recordTheft") {
    // Только владелец и только за персонажа-Вора; иначе — FORBIDDEN.
    if (intent.playerId !== playerId) return null;
    const thief = state.characters.find((c) => c.profileId === playerId);
    if (!thief || !isThief(thief)) return null;
    return action.recordTheft(thief.id, intent.success);
  }

  const char = state.characters.find((c) => c.id === intent.charId);
  // Хост играет с ролью admin, поэтому canEditIdentity здесь не подходит:
  // он пропустил бы любого персонажа. Проверяем владельца и активный бой явно.
  if (!char || char.profileId !== playerId || isBattleParticipant(state, char.id)) return null;

  switch (intent.type) {
    case "setGender":
      return action.setGender(char.id, intent.gender);
    case "setRace":
      return action.setRace(char.id, intent.value);
    case "setRace2":
      return action.setRace2(char.id, intent.value);
    case "setClass":
      return action.setClass(char.id, intent.value);
    case "setClass2":
      return action.setClass2(char.id, intent.value);
    case "toggleHalfBlood":
      return action.toggleHalfBlood(char.id);
    case "toggleSuperMunchkin":
      return action.toggleSuperMunchkin(char.id);
    default:
      return null;
  }
}

export function createHostSession(options: HostSessionOptions): HostSession {
  const { transport, getState, dispatch } = options;
  const deps = options.deps ?? defaultDeps;
  /** peerId → авторизованный playerId (после hello с верным кодом). */
  const peers = new Map<string, string>();
  let revision = 0;

  const dropPeer = (peerId: string): void => {
    peers.delete(peerId);
    try {
      transport.disconnect(peerId);
    } catch {
      // Транспорт мог уже закрыть сокет самостоятельно.
    }
  };

  /**
   * Отправка одному пиру никогда не должна ронять цикл рассылки остальным:
   * при ошибке записи проблемный сокет закрывается и удаляется из комнаты.
   */
  const safeSend = (peerId: string, raw: string): boolean => {
    try {
      transport.sendTo(peerId, raw);
      return true;
    } catch {
      dropPeer(peerId);
      return false;
    }
  };

  const sendError = (peerId: string, code: LanErrorCode, message: string): void => {
    safeSend(
      peerId,
      encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "error", code, message }),
    );
  };

  const sendSnapshot = (peerId: string, snapshot: RoomSnapshot): void => {
    safeSend(
      peerId,
      encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "snapshot", snapshot }),
    );
  };

  const sendCurrentSnapshot = (peerId: string): void => {
    const snapshot = extractRoomSnapshot(getState(), revision);
    sendSnapshot(peerId, snapshot);
  };

  const broadcastState = (): void => {
    revision += 1;
    const snapshot = extractRoomSnapshot(getState(), revision);
    const raw = encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "snapshot", snapshot });
    for (const peerId of [...peers.keys()]) safeSend(peerId, raw);
  };

  const handleHello = (
    peerId: string,
    msg: Extract<ClientMessage, { type: "hello" }>,
  ): void => {
    const current = getState();
    if (msg.roomCode.trim().toUpperCase() !== current.roomCode.trim().toUpperCase()) {
      sendError(peerId, "WRONG_ROOM_CODE", "Неверный код комнаты");
      dropPeer(peerId);
      return;
    }
    // Пустой playerId нельзя превращать в «анонимного» владельца персонажа:
    // иначе такой клиент не сможет доказать право на правки, а несколько
    // анонимов получили бы общий profileId "".
    if (!msg.playerId.trim()) {
      sendError(peerId, "FORBIDDEN", "Не указан идентификатор игрока");
      dropPeer(peerId);
      return;
    }

    const name = msg.playerName.trim() || "Игрок";
    dispatch((state: GameState) => {
      const s = cloneState(state);
      const existing = s.characters.find((c) => c.profileId === msg.playerId);
      if (existing) {
        existing.name = name;
      } else {
        s.characters.push(makeChar(deps.newId(), name, msg.playerId));
        s.events.push({
          id: deps.newId(),
          time: deps.now(),
          label: `Игрок ${name} вошёл в комнату`,
          actor: name,
          entity: msg.playerId,
          kind: "join",
        });
      }
      // Роль, экран и выбранный профиль хоста остаются нетронутыми.
      return s;
    });

    peers.set(peerId, msg.playerId);
    revision += 1;
    const snapshot = extractRoomSnapshot(getState(), revision);
    const welcomeSent = safeSend(
      peerId,
      encodeLanMessage({
        v: LAN_PROTOCOL_VERSION,
        type: "welcome",
        roomCode: getState().roomCode,
        playerId: msg.playerId,
        snapshot,
      }),
    );
    if (!welcomeSent) return;
    for (const other of [...peers.keys()]) {
      if (other !== peerId) sendSnapshot(other, snapshot);
    }
  };

  const closeRoom = (
    reason: RoomClosedReason = "party-deleted",
    payload?: { winnerIds?: string[]; winnerNames?: string[] },
  ): void => {
    const raw = encodeLanMessage({
      v: LAN_PROTOCOL_VERSION,
      type: "roomClosed",
      reason,
      ...(reason === "party-finished"
        ? {
            winnerIds: payload?.winnerIds ?? [],
            winnerNames: payload?.winnerNames ?? [],
          }
        : {}),
    });
    for (const peerId of [...peers.keys()]) safeSend(peerId, raw);
  };

  const handleMessage = (peerId: string, raw: string): void => {
    const msg = parseClientMessage(raw);
    if (!msg) {
      const version = readLanVersion(raw);
      sendError(
        peerId,
        version !== null && version !== LAN_PROTOCOL_VERSION ? "PROTOCOL_MISMATCH" : "INVALID_MESSAGE",
        "Некорректный пакет",
      );
      return;
    }

    if (msg.type === "ping") {
      const pongSent = safeSend(
        peerId,
        encodeLanMessage({
          v: LAN_PROTOCOL_VERSION,
          type: "pong",
          rev: revision,
          ...(msg.ts !== undefined ? { ts: msg.ts } : {}),
        }),
      );
      if (!pongSent) return;
      if (msg.lastRev !== undefined && msg.lastRev !== revision) {
        sendCurrentSnapshot(peerId);
      }
      return;
    }
    if (msg.type === "syncRequest") {
      sendCurrentSnapshot(peerId);
      return;
    }
    if (msg.type === "hello") {
      handleHello(peerId, msg);
      return;
    }

    const ownerId = peers.get(peerId);
    if (!ownerId || ownerId !== msg.playerId) {
      sendError(peerId, "FORBIDDEN", "Клиент не авторизован для этого игрока");
      return;
    }
    const cmd = mapIntent(msg.intent, ownerId, getState());
    if (!cmd) {
      sendError(peerId, "FORBIDDEN", "Действие игроку запрещено");
      return;
    }
    dispatch(cmd);
    broadcastState();
  };

  const unsubscribers = [
    transport.onPeerDisconnect((peerId) => {
      peers.delete(peerId);
    }),
    transport.onPeerMessage(handleMessage),
  ];
  transport.start();

  return {
    broadcastState,
    closeRoom,
    getConnectedPeerIds: () => [...peers.keys()],
    getRevision: () => revision,
    stop: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      peers.clear();
      transport.stop();
    },
  };
}
