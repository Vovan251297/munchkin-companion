// Создание стартового состояния, локальное сохранение и чистые селекторы.
import type {
  Battle,
  CharacterProfile,
  CurseAck,
  EventRecord,
  GameState,
  PartySettings,
  SessionCharacter,
} from "./types";
import type { SessionHistory, SessionHistoryEntry } from "./history";
import { NO_CLASS, HUMAN } from "./constants";

export const STORAGE_KEY = "munchkin-companion-v0.3";
/** Ключ прототипа v0.2: читаем как локальный фолбэк на том же origin. */
export const LEGACY_STORAGE_KEY = "munchkin-ui-v2";

export const defaultSettings: PartySettings = {
  epic: false,
  winLevel: 10,
  turnTimer: false,
  fightTimer: false,
  turnSeconds: 90,
  fightSeconds: 60,
};

/** Границы параметров партии по reference/create-party-screen-plan.md. */
export const MIN_WIN_LEVEL = 2;
export const MAX_WIN_LEVEL = 30;
export const MIN_TIMER_SECONDS = 10;
export const MAX_TIMER_SECONDS = 600;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fallbackUuid(): string {
  const bytes = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 256).toString(16).padStart(2, "0"),
  );
  bytes[6] = ((parseInt(bytes[6], 16) & 0x0f) | 0x40).toString(16).padStart(2, "0");
  bytes[8] = ((parseInt(bytes[8], 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return `${bytes[0]}${bytes[1]}${bytes[2]}${bytes[3]}-${bytes[4]}${bytes[5]}-${bytes[6]}${bytes[7]}-${bytes[8]}${bytes[9]}-${bytes[10]}${bytes[11]}${bytes[12]}${bytes[13]}${bytes[14]}${bytes[15]}`;
}

/** Постоянный идентификатор локального игрока; работает и без crypto.randomUUID. */
export function generatePlayerId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  const native = cryptoApi?.randomUUID?.();
  return typeof native === "string" && UUID_V4.test(native) ? native : fallbackUuid();
}

export function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function validPlayerId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function makeChar(id: string, name: string, profileId: string): SessionCharacter {
  return {
    id,
    profileId,
    name,
    level: 1,
    bonus: 0,
    gender: "Мужской",
    race: HUMAN,
    race2: null,
    cls: NO_CLASS,
    cls2: null,
    halfBlood: false,
    superMunchkin: false,
    cursed: false,
    dead: false,
    maxPower: 1,
    fights: 0,
    wins: 0,
    losses: 0,
    escapes: 0,
    otherOutcomes: 0,
    assists: 0,
    stolenGood: 0,
    stolenBad: 0,
    cursesGot: 0,
    cursesThrown: 0,
    bestMargin: 0,
    raceChoices: {},
    classChoices: {},
    comboChoices: {},
  };
}

export function sampleProfiles(): CharacterProfile[] {
  return [
    { id: "p1", name: "Гимли", plays: 12, wins: 4 },
    { id: "p2", name: "Лютик", plays: 8, wins: 3 },
    { id: "p3", name: "Молния", plays: 5, wins: 1 },
    { id: "p4", name: "Бруно", plays: 3, wins: 1 },
  ];
}

export function sampleCharacters(): SessionCharacter[] {
  const a = makeChar("c1", "Гимли", "p1");
  Object.assign(a, {
    level: 7,
    bonus: 11,
    race: "Дварф",
    cls: "Воин",
    maxPower: 32,
    fights: 12,
    wins: 8,
    losses: 3,
    assists: 2,
    cursesGot: 2,
    bestMargin: 11,
    raceChoices: { Дварф: 8, Эльф: 2 },
    classChoices: { Воин: 7, Вор: 3 },
    comboChoices: { "Дварф + Воин": 5 },
  });

  const b = makeChar("c2", "Лютик", "p2");
  Object.assign(b, {
    level: 6,
    bonus: 8,
    gender: "Женский" as const,
    race: HUMAN,
    cls: "Бард",
    maxPower: 23,
    fights: 8,
    wins: 5,
    assists: 4,
    raceChoices: { Эльф: 4, Человек: 2 },
    classChoices: { Бард: 5 },
  });

  const c = makeChar("c3", "Молния", "p3");
  Object.assign(c, {
    level: 5,
    bonus: 7,
    gender: "Женский" as const,
    race: "Эльф",
    cls: "Волшебник",
    maxPower: 21,
    fights: 7,
    wins: 3,
    assists: 1,
  });

  const d = makeChar("c4", "Бруно", "p4");
  Object.assign(d, {
    level: 4,
    bonus: 6,
    race: HUMAN,
    cls: "Клирик",
    maxPower: 15,
    fights: 5,
    wins: 2,
  });

  return [a, b, c, d];
}

export function sampleEvents(now: number) {
  return [
    {
      id: "e1",
      time: now - 840_000,
      label: "Создана демонстрационная партия",
      actor: "Администратор",
      entity: "party",
      kind: "party",
    },
    {
      id: "e2",
      time: now - 540_000,
      label: "Гимли: уровень 6 → 7",
      actor: "Администратор",
      entity: "c1",
      kind: "level",
    },
    {
      id: "e3",
      time: now - 310_000,
      label: "Лютик: класс → Бард",
      actor: "Лютик",
      entity: "c2",
      kind: "class",
    },
  ];
}

export function createInitialState(now: number = Date.now()): GameState {
  const characters = sampleCharacters();
  return {
    screen: "home",
    role: "admin",
    localPlayerId: generatePlayerId(),
    lastUsedName: "",
    selectedProfileId: "p1",
    profiles: sampleProfiles(),
    characters,
    history: {},
    adminIndex: 0,
    activeCharacterId: characters[0].id,
    settings: { ...defaultSettings },
    roomCode: "7F3K9",
    partyStarted: true,
    battle: null,
    curseAcks: [],
    events: sampleEvents(now),
    toast: "",
    statsTab: "party",
    profileTab: "main",
    rulesQuery: "",
    diceValue: null,
    diceRoll: null,
    timerRunning: false,
    timerLeft: defaultSettings.turnSeconds,
    modal: { kind: "none" },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function numberOr(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Только непустые положительные счётчики; недостающие выборы не синтезируем. */
function normalizeCountMap(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    const label = key.trim();
    const amount = numberOr(count);
    if (!label || amount <= 0) continue;
    result[label] = amount;
  }
  return result;
}

function normalizeEvents(value: unknown): EventRecord[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map((event) => ({
      id: String(event.id ?? ""),
      time: numberOr(event.time),
      label: String(event.label ?? ""),
      actor: String(event.actor ?? ""),
      entity: String(event.entity ?? ""),
      kind: String(event.kind ?? ""),
    }))
    .filter((event) => event.id !== "");
}

function normalizeHistoryEntry(value: unknown, profileId: string): SessionHistoryEntry | null {
  if (!isRecord(value)) return null;
  const sessionKey = String(value.sessionKey ?? "");
  const sessionCharacterId = String(value.sessionCharacterId ?? "");
  if (!sessionKey || !sessionCharacterId) return null;
  return {
    sessionKey,
    profileId: String(value.profileId ?? profileId),
    sessionCharacterId,
    roomCode: String(value.roomCode ?? ""),
    name: String(value.name ?? ""),
    archivedAt: numberOr(value.archivedAt),
    maxPower: numberOr(value.maxPower),
    fights: numberOr(value.fights),
    wins: numberOr(value.wins),
    losses: numberOr(value.losses),
    escapes: numberOr(value.escapes),
    otherOutcomes: numberOr(value.otherOutcomes),
    assists: numberOr(value.assists),
    stolenGood: numberOr(value.stolenGood),
    stolenBad: numberOr(value.stolenBad),
    cursesGot: numberOr(value.cursesGot),
    cursesThrown: numberOr(value.cursesThrown),
    bestMargin: numberOr(value.bestMargin),
    raceChoices: normalizeCountMap(value.raceChoices),
    classChoices: normalizeCountMap(value.classChoices),
    comboChoices: normalizeCountMap(value.comboChoices),
    events: normalizeEvents(value.events),
  };
}

/** Старые v0.3-сохранения не содержат истории — она начинается с пустой. */
function normalizeHistory(value: unknown): SessionHistory {
  if (!isRecord(value)) return {};
  const history: SessionHistory = {};
  for (const [profileId, entries] of Object.entries(value)) {
    if (!Array.isArray(entries)) continue;
    const normalized = entries
      .map((entry) => normalizeHistoryEntry(entry, profileId))
      .filter((entry): entry is SessionHistoryEntry => entry !== null);
    if (normalized.length > 0) history[profileId] = normalized;
  }
  return history;
}

/**
 * Собирает настройки только из поддерживаемых ключей. Старые сохранения
 * содержат online/template — они игнорируются, а реальные значения
 * эпика, победного уровня и независимых таймеров сохраняются.
 */
function normalizeSettings(value: unknown): PartySettings {
  const saved: Record<string, unknown> = isRecord(value) ? value : {};
  return {
    epic: typeof saved.epic === "boolean" ? saved.epic : defaultSettings.epic,
    winLevel: clampInt(
      numberOr(saved.winLevel, defaultSettings.winLevel),
      MIN_WIN_LEVEL,
      MAX_WIN_LEVEL,
    ),
    turnTimer: typeof saved.turnTimer === "boolean" ? saved.turnTimer : defaultSettings.turnTimer,
    fightTimer: typeof saved.fightTimer === "boolean" ? saved.fightTimer : defaultSettings.fightTimer,
    turnSeconds: clampInt(
      numberOr(saved.turnSeconds, defaultSettings.turnSeconds),
      MIN_TIMER_SECONDS,
      MAX_TIMER_SECONDS,
    ),
    fightSeconds: clampInt(
      numberOr(saved.fightSeconds, defaultSettings.fightSeconds),
      MIN_TIMER_SECONDS,
      MAX_TIMER_SECONDS,
    ),
  };
}

/** Приводит частично сохранённое состояние к актуальной схеме (на случай эволюции модели). */
export function normalizeState(partial: Partial<GameState>, base: GameState): GameState {
  const profiles: CharacterProfile[] = Array.isArray(partial.profiles)
    ? partial.profiles.map((p) => ({
        id: p.id,
        name: p.name,
        plays: Number(p.plays) || 0,
        wins: Number(p.wins) || 0,
      }))
    : base.profiles;

  const characters: SessionCharacter[] = Array.isArray(partial.characters)
    ? partial.characters.map((raw) => {
        const saved = raw as SessionCharacter & { curseNext?: unknown; curseAlways?: unknown };
        const { curseNext, curseAlways, ...current } = saved;
        return {
          ...makeChar(current.id, current.name, current.profileId),
          ...current,
          // Миграция v0.2/v0.3: любой старый флаг означает текущее ручное проклятие.
          cursed: Boolean(saved.cursed || curseNext || curseAlways),
        };
      })
    : base.characters;

  const settings = normalizeSettings(partial.settings);

  const selectedProfileId =
    typeof partial.selectedProfileId === "string" ? partial.selectedProfileId : base.selectedProfileId;
  const localPlayerId = validPlayerId(partial.localPlayerId)
    ? partial.localPlayerId.trim()
    : generatePlayerId();

  // Миграция v0.3: история старого профиля доступна локальному игроку,
  // но исходные ключи остаются на месте для совместимости со старыми экранами.
  const history = normalizeHistory(partial.history);
  const legacyEntries = history[selectedProfileId];
  if (localPlayerId !== selectedProfileId && legacyEntries?.length && !history[localPlayerId]) {
    history[localPlayerId] = legacyEntries.map((entry) => ({
      ...entry,
      profileId: localPlayerId,
      events: entry.events.map((event) => ({ ...event })),
    }));
  }

  const savedName = typeof partial.lastUsedName === "string" ? partial.lastUsedName : undefined;
  const selectedName = profiles.find((p) => p.id === selectedProfileId)?.name;
  const lastUsedName = savedName ?? (selectedName?.trim() ? selectedName : "");

  const curseAcks: CurseAck[] = Array.isArray(partial.curseAcks)
    ? partial.curseAcks.filter((ack) => ack && typeof ack === "object")
    : base.curseAcks;

  const next: GameState = {
    ...base,
    ...partial,
    profiles,
    characters,
    selectedProfileId,
    localPlayerId,
    lastUsedName,
    history,
    settings,
    curseAcks,
    // Транзиентное состояние UI всегда начинается заново.
    screen: "home",
    modal: { kind: "none" },
    toast: "",
    diceValue: null,
    diceRoll: null,
    timerRunning: false,
    timerLeft: settings.turnSeconds,
    battle: partial.battle ?? null,
  };

  // Старые сохранения несут activeTurnId; в v0.4 очереди ходов нет.
  delete (next as unknown as Record<string, unknown>).activeTurnId;

  // Неподтверждённое проклятие — не транзиентное UI-состояние: после
  // перезагрузки модалка должна вернуться тому же зрителю.
  const pendingCurse = viewerCurseAck(next);
  if (pendingCurse) {
    const c = next.characters.find((item) => item.id === pendingCurse.charId);
    next.modal = {
      kind: "curse-alert",
      text: `У персонажа ${c?.name ?? "участник"} есть проклятие. Изучите карточку перед боем.`,
    };
  }
  return next;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : (localStorage as StorageLike);
  } catch {
    return null;
  }
}

export function persistState(state: GameState, storage?: StorageLike): void {
  const target = storage ?? browserStorage();
  if (!target) return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // localStorage может быть недоступен (private mode, лимит квоты) — игнорируем.
  }
}

export function loadInitialState(storage?: StorageLike): GameState {
  const base = createInitialState();
  const target = storage ?? browserStorage();
  if (!target) return base;
  // Сначала актуальный ключ v0.3, затем локальный след прототипа v0.2.
  for (const key of [STORAGE_KEY, LEGACY_STORAGE_KEY]) {
    let raw: string | null = null;
    try {
      raw = target.getItem(key);
    } catch {
      raw = null;
    }
    if (!raw) continue;
    try {
      const partial = JSON.parse(raw) as Partial<GameState>;
      if (!isRecord(partial)) continue;
      return normalizeState(partial, base);
    } catch {
      // Повреждённый ключ пропускаем: следующий источник может быть целым.
    }
  }
  return base;
}

// ---------------------------------------------------------------------------
// Чистые селекторы и утилиты (используются и в редьюсере, и на экранах).
// ---------------------------------------------------------------------------

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function findChar(state: GameState, id: string | null | undefined): SessionCharacter | undefined {
  if (!id) return undefined;
  return state.characters.find((c) => c.id === id);
}

export function findProfile(state: GameState, id: string | null | undefined): CharacterProfile | undefined {
  if (!id) return undefined;
  return state.profiles.find((p) => p.id === id);
}

export function currentChar(state: GameState): SessionCharacter {
  return state.characters.find((c) => c.profileId === state.selectedProfileId) ?? state.characters[0];
}

export function activeChar(state: GameState): SessionCharacter {
  return findChar(state, state.activeCharacterId) ?? currentChar(state);
}

export function power(c: SessionCharacter): number {
  return c.level + c.bonus;
}

/**
 * Личная боевая сила участника: его уровень и бонус плюс временные
 * бонус/штраф стороны игроков. Базовая сила второго участника сюда не входит.
 * Вне боя возвращает обычную силу персонажа.
 */
export function personalBattlePower(c: SessionCharacter, battle: Battle): number {
  const participates = battle.heroId === c.id || battle.helperId === c.id;
  if (!participates) return power(c);
  return power(c) + battle.heroBonus - battle.heroDebuff;
}

export function heroTotal(state: GameState, battle: Battle): number {
  const hero = findChar(state, battle.heroId);
  const helper = battle.helperId ? findChar(state, battle.helperId) : undefined;
  return (hero ? power(hero) : 0) + (helper ? power(helper) : 0) + battle.heroBonus - battle.heroDebuff;
}

export function monsterTotal(battle: Battle): number {
  return battle.monsters.reduce((sum, m) => sum + m.power, 0) + battle.monsterBonus - battle.monsterDebuff;
}

export function battleDelta(state: GameState, battle: Battle): number {
  return heroTotal(state, battle) - monsterTotal(battle);
}

export function describeDelta(hero: number, monster: number): { value: string; side: string } {
  const delta = hero - monster;
  if (delta === 0) return { value: "0", side: "Силы равны" };
  if (delta > 0) return { value: `+${delta}`, side: "В пользу игроков" };
  return { value: `−${Math.abs(delta)}`, side: "В пользу монстров" };
}

/** Персонаж участвует в активном бою как герой или помощник. */
export function isBattleParticipant(state: GameState, charId: string): boolean {
  return !!state.battle && (state.battle.heroId === charId || state.battle.helperId === charId);
}

/** Стабильный ключ активного боя для подтверждений проклятия. */
export function battleKey(battle: Battle): string {
  return `${battle.heroId}:${battle.startedAt}`;
}

/**
 * Неподтверждённое проклятие, которое должен увидеть текущий зритель.
 * Админ видит только своё подтверждение, игрок — только своё и только для
 * собственного персонажа. Чужое подтверждение не подставляется.
 */
export function viewerCurseAck(state: GameState): CurseAck | undefined {
  if (!state.battle) return undefined;
  const key = battleKey(state.battle);
  return (state.curseAcks ?? []).find(
    (ack) =>
      !ack.acknowledged &&
      ack.battleKey === key &&
      (state.role === "admin"
        ? ack.audience === "admin"
        : ack.audience === "owner" && ack.ownerProfileId === state.selectedProfileId),
  );
}

/**
 * Право менять пол/расу/класс: админ — всегда; игрок — только своего персонажа
 * и только вне собственного боя (герой и помощник заблокированы).
 */
export function canEditIdentity(state: GameState, charId: string): boolean {
  const c = findChar(state, charId);
  if (!c) return false;
  if (state.role === "admin") return true;
  return c.profileId === state.selectedProfileId && !isBattleParticipant(state, charId);
}

/** Право ставить и снимать ручное проклятие: только администратор. */
export function canCurse(state: GameState, charId: string): boolean {
  return state.role === "admin" && !!findChar(state, charId);
}

/**
 * Ключ активной комбинации рас/классов, не зависящий от порядка.
 * Включённые Полукровка/Суперманчкин входят в ключ даже с пустым вторым
 * слотом: это другая активная конфигурация, а не та же самая комбинация.
 */
export function comboKey(c: SessionCharacter): string {
  const races = [c.race, ...(c.halfBlood && c.race2 ? [c.race2 as string] : [])].sort();
  const classes = [c.cls, ...(c.superMunchkin && c.cls2 ? [c.cls2 as string] : [])]
    .filter((x) => x !== NO_CLASS)
    .sort();
  const flags: string[] = [];
  if (c.halfBlood) flags.push("Полукровка");
  if (c.superMunchkin) flags.push("Суперманчкин");
  return [...races, ...classes, ...flags].join(" + ");
}

/** Сколько слотов рас/классов видно в форме персонажа. */
export function visibleSlots(c: SessionCharacter): { raceSlots: 1 | 2; classSlots: 1 | 2 } {
  return { raceSlots: c.halfBlood ? 2 : 1, classSlots: c.superMunchkin ? 2 : 1 };
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function mostCommon(dict: Record<string, number>, fallback = "Не выбрано"): string {
  const entries = Object.entries(dict).filter(([, v]) => v > 0);
  if (entries.length === 0) return fallback;
  const max = Math.max(...entries.map(([, v]) => v));
  const leaders = entries.filter(([, v]) => v === max).map(([k]) => k);
  return `${leaders.join(", ")} · ${max} ${plural(max, "выбор", "выбора", "выборов")}`;
}

export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  const r = (s % 60).toString().padStart(2, "0");
  return `${m}:${r}`;
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}
