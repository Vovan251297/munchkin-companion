// Транспортно-независимый протокол локальной LAN-синхронизации.
// Никаких DOM/Node API: только чистые типы, JSON и доменные данные.
import { GENDERS } from "../model/constants";
import { cloneState, viewerCurseAck } from "../model/state";
import type {
  Battle,
  CurseAck,
  DiceRoll,
  EventRecord,
  GameState,
  Gender,
  PartySettings,
  SessionCharacter,
} from "../model/types";

export const LAN_PROTOCOL_VERSION = 1;

export type LanErrorCode =
  | "WRONG_ROOM_CODE"
  | "INVALID_MESSAGE"
  | "FORBIDDEN"
  | "PROTOCOL_MISMATCH"
  | "HOST_CLOSED";

/** Общий срез комнаты: приватных локальных полей хоста здесь нет. */
export interface RoomSnapshot {
  roomCode: string;
  partyStarted: boolean;
  settings: PartySettings;
  characters: SessionCharacter[];
  battle: Battle | null;
  events: EventRecord[];
  diceValue: number | null;
  /** Активный показ броска; null — оверлей уже закрыт. */
  diceRoll: DiceRoll | null;
  curseAcks: CurseAck[];
  timerRunning: boolean;
  timerLeft: number;
  /** Монотонный номер ревизии состояния комнаты на хосте. */
  rev: number;
  /** @deprecated Алиас `rev` для обратной совместимости. */
  revision: number;
}

export type RoomClosedReason = "party-deleted" | "party-finished";

export interface PartyFinishedPayload {
  reason: "party-finished";
  winnerIds: string[];
  winnerNames: string[];
}

/** Белый список того, что обычный игрок вправе просить у авторитативного хоста. */
export type PlayerIntent =
  | { type: "setGender"; charId: string; gender: Gender }
  | { type: "setRace"; charId: string; value: string }
  | { type: "setRace2"; charId: string; value: string }
  | { type: "setClass"; charId: string; value: string }
  | { type: "setClass2"; charId: string; value: string }
  | { type: "toggleHalfBlood"; charId: string }
  | { type: "toggleSuperMunchkin"; charId: string }
  | { type: "ackCurse"; ackId: string }
  | { type: "rollDice" }
  | { type: "dismissDice"; rollId: string }
  | { type: "recordTheft"; playerId: string; success: boolean };

export type ClientMessage =
  | { v: 1; type: "hello"; roomCode: string; playerId: string; playerName: string }
  | { v: 1; type: "intent"; playerId: string; intent: PlayerIntent }
  | { v: 1; type: "ping"; ts?: number; lastRev?: number }
  | { v: 1; type: "syncRequest" };

export type HostMessage =
  | { v: 1; type: "welcome"; roomCode: string; playerId: string; snapshot: RoomSnapshot }
  | { v: 1; type: "snapshot"; snapshot: RoomSnapshot }
  | { v: 1; type: "error"; code: LanErrorCode; message: string }
  | { v: 1; type: "pong"; rev: number; ts?: number }
  | {
      v: 1;
      type: "roomClosed";
      reason: RoomClosedReason;
      winnerIds?: string[];
      winnerNames?: string[];
    };

export type LanMessage = ClientMessage | HostMessage;

// ---------------------------------------------------------------------------
// Валидация входящих пакетов. Любая ошибка означает null, никогда — throw.
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isGender(value: unknown): value is Gender {
  return isString(value) && (GENDERS as readonly string[]).includes(value);
}

function isPartySettings(value: unknown): value is PartySettings {
  return (
    isRecord(value) &&
    isBoolean(value.epic) &&
    isFiniteNumber(value.winLevel) &&
    isBoolean(value.turnTimer) &&
    isBoolean(value.fightTimer) &&
    isFiniteNumber(value.turnSeconds) &&
    isFiniteNumber(value.fightSeconds)
  );
}

function isCharacter(value: unknown): value is SessionCharacter {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.profileId) &&
    isString(value.name) &&
    isFiniteNumber(value.level) &&
    isFiniteNumber(value.bonus)
  );
}

function isEvent(value: unknown): value is EventRecord {
  return isRecord(value) && isString(value.id) && isString(value.label);
}

function isCurseAck(value: unknown): value is CurseAck {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.battleKey) &&
    isString(value.charId) &&
    isString(value.ownerProfileId) &&
    (value.audience === "admin" || value.audience === "owner") &&
    (value.participant === "hero" || value.participant === "helper") &&
    isBoolean(value.acknowledged)
  );
}

function parseBattle(value: unknown): Battle | null {
  if (
    !isRecord(value) ||
    !isString(value.heroId) ||
    !Array.isArray(value.monsters) ||
    !value.monsters.every(
      (m) => isRecord(m) && isString(m.id) && isString(m.name) && isFiniteNumber(m.power),
    ) ||
    !isFiniteNumber(value.startedAt)
  ) {
    return null;
  }
  const battle = value as unknown as Battle;
  // Совместимость со старыми снимками без id: ключ боя уже уникален.
  return {
    ...battle,
    id: isString(value.id) && value.id ? value.id : `${battle.heroId}:${battle.startedAt}`,
  };
}

function isDiceRoll(value: unknown): value is DiceRoll {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isFiniteNumber(value.value) &&
    isString(value.rollerId)
  );
}

function parseRoomSnapshot(value: unknown): RoomSnapshot | null {
  if (
    !isRecord(value) ||
    !isString(value.roomCode) ||
    !isBoolean(value.partyStarted) ||
    !isPartySettings(value.settings) ||
    !Array.isArray(value.characters) ||
    !value.characters.every(isCharacter) ||
    !(value.battle === null || parseBattle(value.battle)) ||
    !Array.isArray(value.events) ||
    !value.events.every(isEvent) ||
    !(value.diceValue === null || isFiniteNumber(value.diceValue)) ||
    !(value.diceRoll === null || isDiceRoll(value.diceRoll)) ||
    !Array.isArray(value.curseAcks) ||
    !value.curseAcks.every(isCurseAck) ||
    !isBoolean(value.timerRunning) ||
    !isFiniteNumber(value.timerLeft)
  ) {
    return null;
  }
  const hasRev = isFiniteNumber(value.rev);
  const hasLegacyRevision = isFiniteNumber(value.revision);
  if (!hasRev && !hasLegacyRevision) return null;
  const rev = hasRev ? (value.rev as number) : (value.revision as number);
  const revision = hasLegacyRevision ? (value.revision as number) : rev;
  const snapshot = value as unknown as RoomSnapshot;
  return {
    roomCode: snapshot.roomCode,
    partyStarted: snapshot.partyStarted,
    settings: snapshot.settings,
    characters: snapshot.characters,
    battle: value.battle === null ? null : parseBattle(value.battle),
    events: snapshot.events,
    diceValue: snapshot.diceValue,
    diceRoll: snapshot.diceRoll,
    curseAcks: snapshot.curseAcks,
    timerRunning: snapshot.timerRunning,
    timerLeft: snapshot.timerLeft,
    rev,
    revision,
  };
}

const INTENT_TYPES: readonly string[] = [
  "setGender",
  "setRace",
  "setRace2",
  "setClass",
  "setClass2",
  "toggleHalfBlood",
  "toggleSuperMunchkin",
  "ackCurse",
  "rollDice",
  "dismissDice",
  "recordTheft",
];

export function isPlayerIntent(value: unknown): value is PlayerIntent {
  if (!isRecord(value) || !isString(value.type) || !INTENT_TYPES.includes(value.type)) return false;
  switch (value.type) {
    case "setGender":
      return isString(value.charId) && isGender(value.gender);
    case "setRace":
    case "setRace2":
    case "setClass":
    case "setClass2":
      return isString(value.charId) && isString(value.value);
    case "toggleHalfBlood":
    case "toggleSuperMunchkin":
      return isString(value.charId);
    case "ackCurse":
      return isString(value.ackId);
    case "dismissDice":
      return isString(value.rollId);
    case "rollDice":
      return true;
    case "recordTheft":
      return isString(value.playerId) && isBoolean(value.success);
    default:
      return false;
  }
}

export function encodeLanMessage(msg: LanMessage): string {
  return JSON.stringify(msg);
}

/** Безопасно читает поле версии, даже если остальная структура пакета бита. */
export function readLanVersion(raw: string): number | null {
  try {
    const value: unknown = JSON.parse(raw);
    return isRecord(value) && isFiniteNumber(value.v) ? value.v : null;
  } catch {
    return null;
  }
}

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.v !== LAN_PROTOCOL_VERSION || !isString(value.type)) return null;
    switch (value.type) {
      case "hello":
        return isString(value.roomCode) &&
          isString(value.playerId) &&
          isString(value.playerName)
          ? {
              v: LAN_PROTOCOL_VERSION,
              type: "hello",
              roomCode: value.roomCode,
              playerId: value.playerId,
              playerName: value.playerName,
            }
          : null;
      case "intent":
        return isString(value.playerId) && isPlayerIntent(value.intent)
          ? {
              v: LAN_PROTOCOL_VERSION,
              type: "intent",
              playerId: value.playerId,
              intent: value.intent,
            }
          : null;
      case "ping": {
        if (value.ts !== undefined && !isFiniteNumber(value.ts)) return null;
        if (value.lastRev !== undefined && !isFiniteNumber(value.lastRev)) return null;
        return {
          v: LAN_PROTOCOL_VERSION,
          type: "ping",
          ...(isFiniteNumber(value.ts) ? { ts: value.ts } : {}),
          ...(isFiniteNumber(value.lastRev) ? { lastRev: value.lastRev } : {}),
        };
      }
      case "syncRequest":
        return { v: LAN_PROTOCOL_VERSION, type: "syncRequest" };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function parseHostMessage(raw: string): HostMessage | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.v !== LAN_PROTOCOL_VERSION || !isString(value.type)) return null;
    switch (value.type) {
      case "welcome": {
        const snapshot = parseRoomSnapshot(value.snapshot);
        return isString(value.roomCode) && isString(value.playerId) && snapshot
          ? {
              v: LAN_PROTOCOL_VERSION,
              type: "welcome",
              roomCode: value.roomCode,
              playerId: value.playerId,
              snapshot,
            }
          : null;
      }
      case "snapshot": {
        const snapshot = parseRoomSnapshot(value.snapshot);
        return snapshot
          ? { v: LAN_PROTOCOL_VERSION, type: "snapshot", snapshot }
          : null;
      }
      case "error": {
        const codes: readonly string[] = [
          "WRONG_ROOM_CODE",
          "INVALID_MESSAGE",
          "FORBIDDEN",
          "PROTOCOL_MISMATCH",
          "HOST_CLOSED",
        ];
        return isString(value.code) &&
          codes.includes(value.code) &&
          isString(value.message)
          ? {
              v: LAN_PROTOCOL_VERSION,
              type: "error",
              code: value.code as LanErrorCode,
              message: value.message,
            }
          : null;
      }
      case "pong": {
        if (value.ts !== undefined && !isFiniteNumber(value.ts)) return null;
        if (!isFiniteNumber(value.rev) && !isFiniteNumber(value.ts)) return null;
        const rev = isFiniteNumber(value.rev) ? value.rev : -1;
        return {
          v: LAN_PROTOCOL_VERSION,
          type: "pong",
          rev,
          ...(isFiniteNumber(value.ts) ? { ts: value.ts } : {}),
        };
      }
      case "roomClosed": {
        if (value.reason === "party-deleted") {
          return { v: LAN_PROTOCOL_VERSION, type: "roomClosed", reason: "party-deleted" };
        }
        if (value.reason === "party-finished") {
          const winnerIds = Array.isArray(value.winnerIds)
            ? value.winnerIds.filter((id): id is string => typeof id === "string")
            : [];
          const winnerNames = Array.isArray(value.winnerNames)
            ? value.winnerNames.filter((n): n is string => typeof n === "string")
            : [];
          return {
            v: LAN_PROTOCOL_VERSION,
            type: "roomClosed",
            reason: "party-finished",
            winnerIds,
            winnerNames,
          };
        }
        return null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Снимки комнаты.
// ---------------------------------------------------------------------------

export function extractRoomSnapshot(state: GameState, revision: number): RoomSnapshot {
  const copy = cloneState(state);
  return {
    roomCode: copy.roomCode,
    partyStarted: copy.partyStarted,
    settings: copy.settings,
    characters: copy.characters,
    battle: copy.battle,
    events: copy.events,
    diceValue: copy.diceValue,
    diceRoll: copy.diceRoll,
    curseAcks: copy.curseAcks,
    timerRunning: copy.timerRunning,
    timerLeft: copy.timerLeft,
    rev: revision,
    revision,
  };
}

/**
 * Накатывает общие поля комнаты на локальный стор клиента. Приватные поля
 * устройства и пользовательские экраны не перезаписываются снимком хоста.
 */
export function applyRoomSnapshot(localState: GameState, snapshot: RoomSnapshot): GameState {
  const base = cloneState(localState);
  const incoming = structuredClone(snapshot);
  const previousBattleId = base.battle?.id ?? null;
  const incomingBattleId = incoming.battle?.id ?? null;
  const next: GameState = {
    ...base,
    // Локальная идентичность и история принадлежат устройству.
    localPlayerId: base.localPlayerId,
    lastUsedName: base.lastUsedName,
    history: base.history,
    role: "player",
    selectedProfileId: base.localPlayerId,
    statsTab: base.statsTab,
    rulesQuery: base.rulesQuery,
    profileTab: base.profileTab,
    // Общие поля комнаты — авторитативно от хоста.
    roomCode: incoming.roomCode,
    partyStarted: incoming.partyStarted,
    settings: incoming.settings,
    characters: incoming.characters,
    battle: incoming.battle,
    events: incoming.events,
    diceValue: incoming.diceValue,
    diceRoll: incoming.diceRoll,
    curseAcks: incoming.curseAcks,
    timerRunning: incoming.timerRunning,
    timerLeft: incoming.timerLeft,
  };

  const own = next.characters.find((c) => c.profileId === base.localPlayerId);
  if (own) next.activeCharacterId = own.id;

  // Автопереход ровно один раз на старт конкретного боя: только по смене id.
  // Обновления силы/монстров в том же бою не возвращают игрока с других экранов.
  if (incomingBattleId && incomingBattleId !== previousBattleId) {
    next.screen = "battle";
  } else if (!incomingBattleId && next.screen === "battle") {
    // Бой завершён или удалён: не оставляем клиента на пустом экране боя.
    next.screen = next.role === "admin" ? "admin" : "player";
  } else if (next.screen === "lobby" && next.partyStarted) {
    next.screen = "player";
  }

  const pending = viewerCurseAck(next);
  if (pending) {
    const char = next.characters.find((c) => c.id === pending.charId);
    next.modal = {
      kind: "curse-alert",
      text: `У персонажа ${char?.name ?? "участник"} есть проклятие. Изучите карточку перед боем.`,
    };
  } else if (next.modal.kind === "curse-alert") {
    next.modal = { kind: "none" };
  }
  return next;
}
