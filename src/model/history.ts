// История завершённых партий по постоянным профилям.
// Чистые функции: архивирование идемпотентно, агрегация не меняет входные данные.
// createRoom / удаление: archiveSession(...) до сброса или удаления персонажа.
// Stats: aggregateProfile(...) — архив плюс текущее участие без двойного счёта.
import type { EventRecord, SessionCharacter } from "./types";

/** Счётчики, которые переносятся из участия в партии в историю профиля. */
export interface SessionCounts {
  fights: number;
  wins: number;
  losses: number;
  escapes: number;
  otherOutcomes: number;
  assists: number;
  stolenGood: number;
  stolenBad: number;
  cursesGot: number;
  cursesThrown: number;
}

/** Завершённое участие в партии. Профиль и комната — разные сущности. */
export interface SessionHistoryEntry extends SessionCounts {
  /** Стабильный ключ участия: комната + персонаж этой комнаты. */
  sessionKey: string;
  profileId: string;
  sessionCharacterId: string;
  roomCode: string;
  /** Имя на момент завершения партии. */
  name: string;
  archivedAt: number;
  maxPower: number;
  /** Лучший перевес в победе; может быть отрицательным, если так решили правила. */
  bestMargin: number;
  raceChoices: Record<string, number>;
  classChoices: Record<string, number>;
  comboChoices: Record<string, number>;
  /** Снимок журнала комнаты на момент архивирования: время и автор сохранены. */
  events: EventRecord[];
  /** Участвовал ли этот профиль в победе завершённой партии. */
  winner: boolean;
  /** Имена победителей партии (сохраняются в записи для аудита/отображения). */
  winnerNames: string[];
}

/** История по профилям: profileId → завершённые участия в партиях. JSON-сериализуема. */
export type SessionHistory = Record<string, SessionHistoryEntry[]>;

export interface ArchiveMeta {
  roomCode: string;
  /** Момент архивирования; по умолчанию Date.now(). */
  archivedAt?: number;
  /** Журнал текущей комнаты; сохраняется снимком в каждом участии. */
  events?: readonly EventRecord[];
  /** Победители завершённой партии (profileId персонажей комнаты). */
  winnerIds?: readonly string[];
  /** Имена победителей на момент завершения. */
  winnerNames?: readonly string[];
}

/** Текущая партия, которую можно добавить к истории без архивирования. */
export interface CurrentSession {
  character: SessionCharacter;
  roomCode: string;
}

export interface ChoiceTotals {
  race: Record<string, number>;
  class: Record<string, number>;
  combo: Record<string, number>;
}

/** Все лидеры с максимальным числом выборов; ties не теряются. */
export interface ChoiceLeader {
  values: string[];
  count: number;
}

export interface ChoiceFavorites {
  race: ChoiceLeader | null;
  class: ChoiceLeader | null;
  combo: ChoiceLeader | null;
}

export interface ProfileHistorySummary extends SessionCounts {
  profileId: string;
  sessions: number;
  maxPower: number;
  /** null, если побед ещё не было. */
  bestMargin: number | null;
  choices: ChoiceTotals;
  favorites: ChoiceFavorites;
}

/** Стабильный ключ одного участия в комнате. */
export function makeSessionKey(roomCode: string, sessionCharacterId: string): string {
  return `${roomCode}:${sessionCharacterId}`;
}

function entryFromCharacter(
  character: SessionCharacter,
  meta: ArchiveMeta,
  archivedAt: number,
): SessionHistoryEntry {
  const winnerIds = meta.winnerIds ?? [];
  const winnerNames = meta.winnerNames ?? [];
  return {
    sessionKey: makeSessionKey(meta.roomCode, character.id),
    profileId: character.profileId,
    sessionCharacterId: character.id,
    roomCode: meta.roomCode,
    name: character.name,
    archivedAt,
    maxPower: character.maxPower,
    fights: character.fights,
    wins: character.wins,
    losses: character.losses,
    escapes: character.escapes,
    otherOutcomes: character.otherOutcomes,
    assists: character.assists,
    stolenGood: character.stolenGood,
    stolenBad: character.stolenBad,
    cursesGot: character.cursesGot,
    cursesThrown: character.cursesThrown,
    bestMargin: character.bestMargin,
    // Копии, чтобы дальнейшие изменения персонажа не меняли архив.
    raceChoices: { ...character.raceChoices },
    classChoices: { ...character.classChoices },
    comboChoices: { ...character.comboChoices },
    // Копия журнала: архив не зависит от очистки активного журнала новой комнаты.
    events: (meta.events ?? []).map((event) => ({ ...event })),
    winner: winnerIds.includes(character.id),
    winnerNames: winnerNames.map((name) => String(name)),
  };
}

/**
 * Добавляет завершённое участие в историю профиля.
 * Повторный вызов с тем же sessionKey ничего не меняет.
 */
export function archiveSession(
  history: SessionHistory,
  character: SessionCharacter,
  meta: ArchiveMeta,
): SessionHistory {
  const sessionKey = makeSessionKey(meta.roomCode, character.id);
  const entries = history[character.profileId] ?? [];
  if (entries.some((entry) => entry.sessionKey === sessionKey)) return history;

  const entry = entryFromCharacter(character, meta, meta.archivedAt ?? Date.now());
  return { ...history, [character.profileId]: [...entries, entry] };
}

/** Архивирует всех участников комнаты, например перед созданием новой партии. */
export function archiveCharacters(
  history: SessionHistory,
  characters: readonly SessionCharacter[],
  meta: ArchiveMeta,
): SessionHistory {
  return characters.reduce(
    (acc, character) => archiveSession(acc, character, meta),
    history,
  );
}

type StatsSource = SessionCounts & {
  maxPower: number;
  bestMargin: number;
  raceChoices: Record<string, number>;
  classChoices: Record<string, number>;
  comboChoices: Record<string, number>;
};

/**
 * Счётчики выбора пополняет только редьюсер при подтверждённом изменении.
 * Поэтому любая непустая запись — это реальный выбор (в том числе «Человек»
 * после «Эльфа» и явно сформированная комбинация). Стартовое состояние
 * «Человек / Без класса» в счётчики не пишется и само по себе сюда не попадает.
 */
function addChoices(target: Record<string, number>, source: Record<string, number>): void {
  for (const [key, value] of Object.entries(source)) {
    const label = key.trim();
    if (!label || !Number.isFinite(value) || value <= 0) continue;
    target[label] = (target[label] ?? 0) + value;
  }
}

function choiceLeaders(totals: Record<string, number>): ChoiceLeader | null {
  const entries = Object.entries(totals).filter(([, count]) => count > 0);
  if (entries.length === 0) return null;

  const count = Math.max(...entries.map(([, value]) => value));
  const values = entries
    .filter(([, value]) => value === count)
    .map(([key]) => key)
    .sort();
  return { values, count };
}

/**
 * Сводка по профилю: архивные партии и, при необходимости, текущее участие.
 * Текущая партия не учитывается повторно, если её sessionKey уже в истории.
 */
export function aggregateProfile(
  history: Readonly<SessionHistory>,
  profileId: string,
  current?: CurrentSession,
): ProfileHistorySummary {
  const archived = history[profileId] ?? [];
  let sources: readonly StatsSource[] = archived;

  if (current && current.character.profileId === profileId) {
    const currentKey = makeSessionKey(current.roomCode, current.character.id);
    if (!archived.some((entry) => entry.sessionKey === currentKey)) {
      sources = [...archived, current.character];
    }
  }

  const counts: SessionCounts = {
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
  };
  const choices: ChoiceTotals = { race: {}, class: {}, combo: {} };
  let maxPower = 0;
  let bestMargin: number | null = null;

  for (const source of sources) {
    counts.fights += source.fights;
    counts.wins += source.wins;
    counts.losses += source.losses;
    counts.escapes += source.escapes;
    counts.otherOutcomes += source.otherOutcomes;
    counts.assists += source.assists;
    counts.stolenGood += source.stolenGood;
    counts.stolenBad += source.stolenBad;
    counts.cursesGot += source.cursesGot;
    counts.cursesThrown += source.cursesThrown;

    maxPower = Math.max(maxPower, source.maxPower);
    if (source.wins > 0) {
      bestMargin =
        bestMargin === null ? source.bestMargin : Math.max(bestMargin, source.bestMargin);
    }

    addChoices(choices.race, source.raceChoices);
    addChoices(choices.class, source.classChoices);
    addChoices(choices.combo, source.comboChoices);
  }

  return {
    profileId,
    sessions: sources.length,
    ...counts,
    maxPower,
    bestMargin,
    choices,
    favorites: {
      race: choiceLeaders(choices.race),
      class: choiceLeaders(choices.class),
      combo: choiceLeaders(choices.combo),
    },
  };
}
