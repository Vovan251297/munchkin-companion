// Чистый редьюсер игрового состояния. Каждая команда — функция (state, payload) => state.
// Побочные эффекты (время, id, случайность) вынесены в ReducerDeps для тестируемости.
import type {
  Action,
  BattleModKey,
  GameState,
  Gender,
  ModalState,
  Outcome,
  ProfileTab,
  RareEventKey,
  Role,
  ScreenId,
  SessionCharacter,
  StatsTab,
  TimerKind,
} from "./types";
import {
  battleDelta,
  battleKey,
  canCurse,
  canEditIdentity,
  clampInt,
  cloneState,
  comboKey,
  currentChar,
  findChar,
  heroTotal,
  isBattleParticipant,
  isThief,
  makeChar,
  MAX_TIMER_SECONDS,
  MAX_WIN_LEVEL,
  MIN_TIMER_SECONDS,
  MIN_WIN_LEVEL,
  monsterTotal,
  personalBattlePower,
  power,
  viewerCurseAck,
} from "./state";
import { archiveCharacters, makeSessionKey } from "./history";
import { CLASSES, NO_CLASS, RACES, SECOND_CLASSES } from "./constants";

/**
 * Экшены управления текущей партией. Объявлены здесь, чтобы не менять
 * общий Action из types.ts: фабрики возвращают Action для совместимости
 * с существующими dispatch-подписями, а редьюсер принимает расширенный тип.
 */
type PartyManagementAction = { type: "reset-party" } | { type: "delete-party" };
export type ReducerAction = Action | PartyManagementAction;

export interface ReducerDeps {
  now: () => number;
  random: () => number;
  newId: () => string;
}

export const defaultDeps: ReducerDeps = {
  now: () => Date.now(),
  random: Math.random,
  newId: () => "id-" + Math.random().toString(36).slice(2, 10),
};

function actorName(s: GameState): string {
  return s.role === "admin" ? "Администратор" : currentChar(s)?.name ?? "Игрок";
}

function pushEvent(
  s: GameState,
  deps: ReducerDeps,
  label: string,
  entity: string,
  kind: string,
  actor?: string,
): void {
  s.events.push({
    id: deps.newId(),
    time: deps.now(),
    label,
    entity,
    kind,
    actor: actor ?? actorName(s),
  });
  // Журнал не обрезаем: события живут до архивации комнаты в историю профиля.
}

/**
 * Личный максимум силы персонажа. В бою для героя и помощника учитываются
 * временные бонус/штраф стороны игроков, но не базовая сила напарника.
 * Максимум только растёт: отрицательная текущая сила его не уменьшает.
 */
function updateMaxPower(s: GameState, charId: string | null): void {
  const c = findChar(s, charId);
  if (!c) return;
  const value = s.battle ? personalBattlePower(c, s.battle) : power(c);
  c.maxPower = Math.max(c.maxPower, value);
}

/** Значение входит в справочный список (расы/классы), иначе команда отклоняется. */
function isListed(list: readonly string[], value: unknown): value is string {
  return typeof value === "string" && list.includes(value);
}

function recordCombo(c: SessionCharacter): void {
  const key = comboKey(c);
  c.comboChoices[key] = (c.comboChoices[key] ?? 0) + 1;
}

function setToast(s: GameState, text: string): GameState {
  s.toast = text;
  return s;
}

/**
 * Создаёт подтверждения для админа и владельца персонажа. Хост, который сам
 * играет этим персонажем, подтверждает проклятие один раз. Повторное добавление
 * того же персонажа в тот же бой не дублирует записи.
 */
function requestCurseAcks(
  s: GameState,
  deps: ReducerDeps,
  char: SessionCharacter,
  participant: "hero" | "helper",
  skipAudience: "admin" | "owner" | null = null,
): void {
  if (!char.cursed) return;
  if (!s.battle) return;
  if (!Array.isArray(s.curseAcks)) s.curseAcks = [];
  const key = battleKey(s.battle);
  const hostPlaysHimself = s.role === "admin" && char.profileId === s.localPlayerId;
  const audiences: readonly ("admin" | "owner")[] = hostPlaysHimself
    ? ["admin"]
    : ["admin", "owner"];
  for (const audience of audiences) {
    // Хост уже подтвердил проклятие до старта боя: не показываем ему alert повторно.
    if (audience === skipAudience) continue;
    const exists = s.curseAcks.some(
      (ack) =>
        ack.battleKey === key &&
        ack.charId === char.id &&
        ack.audience === audience,
    );
    if (exists) continue;
    s.curseAcks.push({
      id: deps.newId(),
      battleKey: key,
      charId: char.id,
      ownerProfileId: char.profileId,
      participant,
      audience,
      acknowledged: false,
    });
  }
}

/**
 * Свежий код комнаты из deps.newId: одинаковые коды не переиспользуются,
 * а сессионные персонажи получают новые id, поэтому ключи архива не сталкиваются.
 */
function freshRoomCode(deps: ReducerDeps): string {
  const normalized = deps.newId().replace(/[^a-z0-9]/gi, "").toUpperCase();
  return (normalized || "ROOM").slice(0, 5).padEnd(5, "X");
}

/**
 * Снимок текущей партии в постоянную историю профилей.
 * Профильные plays растут только при реально новом sessionKey,
 * поэтому повторные сбросы/клики не удваивают участие.
 */
function archiveParticipants(
  s: GameState,
  deps: ReducerDeps,
  characters: readonly SessionCharacter[],
  options: { winnerIds?: readonly string[]; winnerNames?: readonly string[] } = {},
): void {
  if (characters.length === 0) return;
  const previous = s.history ?? {};
  const winnerIds = options.winnerIds ?? [];
  const winnerNames = options.winnerNames ?? [];
  s.history = archiveCharacters(previous, characters, {
    roomCode: s.roomCode,
    archivedAt: deps.now(),
    events: s.events,
    winnerIds,
    winnerNames,
  });
  for (const character of characters) {
    const sessionKey = makeSessionKey(s.roomCode, character.id);
    const alreadyArchived = (previous[character.profileId] ?? []).some(
      (entry) => entry.sessionKey === sessionKey,
    );
    if (alreadyArchived) continue;
    let profile = s.profiles.find((p) => p.id === character.profileId);
    if (!profile) {
      profile = { id: character.profileId, name: character.name, plays: 0, wins: 0 };
      s.profiles.push(profile);
    }
    profile.plays = (profile.plays ?? 0) + 1;
    if (winnerIds.includes(character.id)) profile.wins = (profile.wins ?? 0) + 1;
  }
}

function defaultWinnerIds(s: GameState): string[] {
  if (s.characters.length === 0) return [];
  const maxLevel = Math.max(...s.characters.map((c) => c.level));
  return s.characters.filter((c) => c.level === maxLevel).map((c) => c.id);
}

function partyRoomSummary(s: GameState): { roomCode: string; participants: number; battles: number } {
  const battles = s.events.filter((event) => event.kind === "battle" && event.label.startsWith("Бой ")).length;
  return { roomCode: s.roomCode, participants: s.characters.length, battles };
}

/**
 * Держит state.modal в согласии с неподтверждённым проклятием текущего зрителя.
 * Это позволяет модалке переживать смену роли/профиля и перезагрузку.
 */
function syncCurseModal(s: GameState): void {
  const ack = viewerCurseAck(s);
  if (!ack) {
    if (s.modal.kind === "curse-alert") s.modal = { kind: "none" };
    return;
  }
  const c = findChar(s, ack.charId);
  s.modal = {
    kind: "curse-alert",
    text: `У персонажа ${c?.name ?? "участник"} есть проклятие. Изучите карточку перед боем.`,
  };
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  win: "победа игроков",
  loss: "поражение игроков",
  escape: "побег",
  "monsters-discarded": "монстры скинуты",
};

export function reduce(
  state: GameState,
  action: ReducerAction,
  deps: ReducerDeps = defaultDeps,
): GameState {
  switch (action.type) {
    case "go": {
      const s = cloneState(state);
      s.screen = action.screen;
      s.modal = { kind: "none" };
      if (action.screen === "character") s.profileTab = "main";
      syncCurseModal(s);
      return s;
    }

    case "openProfile": {
      const s = cloneState(state);
      const char = s.characters.find((c) => c.profileId === action.profileId);
      s.selectedProfileId = action.profileId;
      s.modal = { kind: "none" };
      s.profileTab = "main";
      if (char) {
        s.activeCharacterId = char.id;
        s.screen = "character";
      } else {
        // У профиля больше нет участия в текущей комнате: показываем его
        // собственную историю, а не карточку чужого персонажа.
        s.activeCharacterId = "";
        s.statsTab = "all";
        s.screen = "stats";
      }
      syncCurseModal(s);
      return s;
    }

    case "openCharacter": {
      const s = cloneState(state);
      s.activeCharacterId = action.charId;
      s.modal = { kind: "none" };
      s.profileTab = "main";
      s.screen = "character";
      syncCurseModal(s);
      return s;
    }

    case "createProfile": {
      const name = action.name.trim();
      if (!name) return setToast(cloneState(state), "Введите имя персонажа");
      const s = cloneState(state);
      const pid = deps.newId();
      s.profiles.push({ id: pid, name, plays: 0, wins: 0 });
      s.selectedProfileId = pid;
      const c = makeChar(deps.newId(), name, pid);
      s.characters.push(c);
      s.activeCharacterId = c.id;
      pushEvent(s, deps, `Создан профиль ${name}`, pid, "profile");
      s.screen = "home";
      s.modal = { kind: "none" };
      return s;
    }

    case "joinRoom": {
      if (action.playerName === undefined) {
        // v0.3: вход через постоянный профиль в демо-комнату.
        const enteredCode = action.roomCode?.trim().toUpperCase();
        const currentCode = state.roomCode.trim().toUpperCase();
        if (enteredCode !== undefined && enteredCode !== currentCode) {
          return setToast(
            cloneState(state),
            `Неверный код комнаты. Текущая демо-комната: ${state.roomCode}`,
          );
        }
        const s = cloneState(state);
        s.selectedProfileId = action.profileId;
        s.role = "player";
        // В уже запущенную демо-партию игрок попадает сразу в свой экран.
        s.screen = s.partyStarted ? "player" : "lobby";
        s.modal = { kind: "none" };
        syncCurseModal(s);
        return s;
      }

      // v0.4: локальный игрок входит по имени, без записи в profiles[].
      const trimmedName = action.playerName.trim();
      if (trimmedName.length === 0) return setToast(cloneState(state), "Введите имя в партии");
      const normalizedCode = (action.roomCode ?? "").trim().toUpperCase();
      if (normalizedCode.length === 0) {
        return setToast(cloneState(state), "Введите код комнаты");
      }
      const s = cloneState(state);
      const pid = action.profileId || s.localPlayerId;
      s.roomCode = normalizedCode;
      s.role = "player";
      s.selectedProfileId = pid;
      s.lastUsedName = trimmedName;
      s.screen = "lobby";
      const existing = s.characters.find((c) => c.profileId === pid);
      if (existing) {
        existing.name = trimmedName;
        s.activeCharacterId = existing.id;
      } else {
        const newChar = makeChar(deps.newId(), trimmedName, pid);
        s.characters.push(newChar);
        s.activeCharacterId = newChar.id;
      }
      pushEvent(
        s,
        deps,
        `Игрок ${trimmedName} вошёл в комнату ${normalizedCode}`,
        pid,
        "join",
        trimmedName,
      );
      s.toast = "";
      s.modal = { kind: "none" };
      syncCurseModal(s);
      return s;
    }

    case "createRoom": {
      const hostName = action.hostName?.trim();
      if (hostName === "") return setToast(cloneState(state), "Введите имя в партии");
      const s = cloneState(state);
      // Сначала архивируем текущую партию и её журнал, только потом
      // сбрасываем участников: прошлая статистика не теряется.
      archiveParticipants(s, deps, s.characters);
      s.partyStarted = false;
      s.role = "admin";
      if (hostName === undefined) {
        // v0.3: каждый постоянный профиль входит человеком 1-го уровня.
        s.characters = s.characters.map((c) => makeChar(deps.newId(), c.name, c.profileId));
      } else {
        // v0.4: хост всегда играет под своим постоянным localPlayerId.
        const hostChar = makeChar(deps.newId(), hostName, s.localPlayerId);
        s.characters = [hostChar];
        s.selectedProfileId = s.localPlayerId;
        s.lastUsedName = hostName;
      }
      // Профили и их история не затираются. Новые session id и код комнаты
      // исключают коллизии архивных ключей.
      s.adminIndex = 0;
      s.battle = null;
      s.diceRoll = null;
      s.curseAcks = [];
      s.activeCharacterId = s.characters[0]?.id ?? "";
      s.events = [];
      s.timerRunning = false;
      s.timerLeft = s.settings.turnSeconds;
      s.roomCode = freshRoomCode(deps);
      pushEvent(s, deps, "Создана комната: все персонажи начинают с уровня 1", "party", "party");
      s.screen = "lobby";
      s.modal = { kind: "none" };
      return s;
    }

    case "openFinishPartyModal": {
      if (state.role !== "admin") return state;
      if (state.characters.length === 0) return state;
      const s = cloneState(state);
      s.modal = {
        kind: "finish-party",
        suggestedWinnerIds: defaultWinnerIds(s),
        triggeredByWinLevel: false,
      };
      return s;
    }

    case "finishParty": {
      const confirmedByHost = action.confirmedByHost === true;
      if (state.role !== "admin" && !confirmedByHost) return state;
      if (state.characters.length === 0) {
        return setToast(cloneState(state), "Нет активной партии для завершения");
      }
      const requestedIds = Array.isArray(action.winnerIds) ? action.winnerIds : [];
      const uniqueRequested = [...new Set(requestedIds.filter((id): id is string => typeof id === "string" && id.length > 0))];
      const winners = uniqueRequested
        .map((id) => findChar(state, id))
        .filter((c): c is SessionCharacter => c !== undefined);
      if (winners.length === 0) {
        return setToast(cloneState(state), "Выберите хотя бы одного победителя");
      }
      const winnerIds = winners.map((c) => c.id);
      const winnerNames =
        Array.isArray(action.winnerNames) && action.winnerNames.length > 0
          ? action.winnerNames.filter((n): n is string => typeof n === "string" && n.trim().length > 0)
          : winners.map((c) => c.name);

      const s = cloneState(state);
      const summary = partyRoomSummary(s);
      // Завершение партии закрывает активный бой, если он ещё шёл.
      if (s.battle) {
        s.battle = null;
        s.curseAcks = [];
        s.timerRunning = false;
        s.timerLeft = s.settings.turnSeconds;
      }
      pushEvent(
        s,
        deps,
        `Партия завершена. Победитель: ${winnerNames.join(", ")}`,
        "party",
        "party",
      );
      archiveParticipants(s, deps, s.characters, { winnerIds, winnerNames });

      s.roomCode = "";
      s.partyStarted = false;
      s.characters = [];
      s.activeCharacterId = "";
      s.battle = null;
      s.curseAcks = [];
      s.events = [];
      s.diceValue = null;
      s.diceRoll = null;
      s.timerRunning = false;
      s.timerLeft = s.settings.turnSeconds;
      s.toast = "";
      s.screen = "home";
      s.modal = { kind: "party-finished", winnerNames, roomSummary: summary };
      return s;
    }

    case "reset-party": {
      // Новая игра тем же составом: комната, LAN-сессия и история не трогаются.
      if (state.role !== "admin") return state;
      const s = cloneState(state);
      s.characters = s.characters.map((c) => ({
        ...makeChar(c.id, c.name, c.profileId),
        gender: c.gender,
      }));
      s.battle = null;
      s.curseAcks = [];
      s.diceValue = null;
      s.diceRoll = null;
      s.timerRunning = false;
      s.timerLeft = s.settings.turnSeconds;
      s.modal = { kind: "none" };
      s.events = [];
      pushEvent(s, deps, "Партия сброшена — начата новая игра", "party", "party");
      s.toast = "Партия сброшена";
      return s;
    }

    case "delete-party": {
      // Удаление доступно любой роли: зависшую партию можно покинуть без хоста.
      // Архив не пополняется — текущая партия в историю не попадает.
      const s = cloneState(state);
      s.roomCode = "";
      s.partyStarted = false;
      s.characters = [];
      s.activeCharacterId = "";
      // Идентичность устройства и накопленная статистика сохраняются:
      // удаляется только текущая партия, а не профиль/история «За всё время».
      s.selectedProfileId = "";
      s.battle = null;
      s.curseAcks = [];
      s.events = [];
      s.diceValue = null;
      s.diceRoll = null;
      s.timerRunning = false;
      s.timerLeft = s.settings.turnSeconds;
      s.modal = { kind: "none" };
      s.screen = "home";
      s.toast = "Партия удалена";
      return s;
    }

    case "startParty": {
      // Повторный клик не создаёт новых событий и не задваивает участие.
      if (state.role !== "admin" || state.partyStarted) return state;
      const s = cloneState(state);
      s.timerLeft = s.settings.turnSeconds;
      s.timerRunning = false;
      s.partyStarted = true;
      pushEvent(s, deps, "Партия началась", "party", "party");
      s.screen = s.role === "admin" ? "admin" : "player";
      return s;
    }

    case "setRole": {
      const s = cloneState(state);
      s.role = action.role;
      syncCurseModal(s);
      return s;
    }

    case "setEpic": {
      const s = cloneState(state);
      s.settings.epic = action.epic;
      s.settings.winLevel = action.epic ? 20 : 10;
      return s;
    }

    case "setWinLevel": {
      const level = Number(action.level);
      if (!Number.isFinite(level)) return state;
      const s = cloneState(state);
      s.settings.winLevel = clampInt(level, MIN_WIN_LEVEL, MAX_WIN_LEVEL);
      return s;
    }

    case "toggleTimerSetting": {
      const s = cloneState(state);
      if (action.kind === "turn") s.settings.turnTimer = !s.settings.turnTimer;
      else s.settings.fightTimer = !s.settings.fightTimer;
      return s;
    }

    case "setTimerSeconds": {
      const seconds = Number(action.seconds);
      if (!Number.isFinite(seconds)) return state;
      const s = cloneState(state);
      const value = clampInt(seconds, MIN_TIMER_SECONDS, MAX_TIMER_SECONDS);
      if (action.kind === "turn") s.settings.turnSeconds = value;
      else s.settings.fightSeconds = value;
      return s;
    }

    case "setProfileTab": {
      const s = cloneState(state);
      s.profileTab = action.tab;
      return s;
    }

    case "setStatsTab": {
      const s = cloneState(state);
      s.statsTab = action.tab;
      return s;
    }

    case "setRulesQuery": {
      const s = cloneState(state);
      s.rulesQuery = action.query;
      return s;
    }

    case "nextAdmin": {
      if (state.role !== "admin" || state.characters.length === 0) return state;
      const s = cloneState(state);
      s.adminIndex = (s.adminIndex + 1) % s.characters.length;
      return s;
    }

    case "prevAdmin": {
      if (state.role !== "admin" || state.characters.length === 0) return state;
      const s = cloneState(state);
      s.adminIndex = (s.adminIndex - 1 + s.characters.length) % s.characters.length;
      return s;
    }

    case "stepLevel": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") {
        return setToast(cloneState(state), "Уровень меняет только администратор");
      }
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const prevLevel = target.level;
      target.level = Math.max(1, target.level + action.delta);
      updateMaxPower(s, target.id);
      pushEvent(s, deps, `${target.name}: уровень изменён на ${target.level}`, target.id, "level");
      if (prevLevel < s.settings.winLevel && target.level >= s.settings.winLevel) {
        s.modal = { kind: "finish-party", suggestedWinnerIds: [target.id], triggeredByWinLevel: true };
      }
      return s;
    }

    case "stepBonus": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") {
        return setToast(cloneState(state), "Бонус меняет только администратор");
      }
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.bonus += action.delta;
      updateMaxPower(s, target.id);
      pushEvent(s, deps, `${target.name}: бонус изменён на ${target.bonus}`, target.id, "bonus");
      return s;
    }

    case "setLevel": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const prevLevel = target.level;
      target.level = Math.max(1, Math.round(action.value));
      updateMaxPower(s, target.id);
      pushEvent(s, deps, `${target.name}: уровень установлен ${target.level}`, target.id, "level");
      if (prevLevel < s.settings.winLevel && target.level >= s.settings.winLevel) {
        s.modal = { kind: "finish-party", suggestedWinnerIds: [target.id], triggeredByWinLevel: true };
      }
      return s;
    }

    case "setBonus": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.bonus = Math.round(action.value);
      updateMaxPower(s, target.id);
      pushEvent(s, deps, `${target.name}: бонус установлен ${target.bonus}`, target.id, "bonus");
      return s;
    }

    case "setGender": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Смена пола заблокирована во время боя");
      }
      if (c.gender === action.gender) return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const before = target.gender;
      target.gender = action.gender;
      pushEvent(s, deps, `${target.name}: пол ${before} → ${target.gender}`, target.id, "gender", actorName(s));
      return s;
    }

    case "setRace": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Смена расы заблокирована во время боя");
      }
      if (typeof action.value !== "string") return state;
      const value = action.value.trim();
      if (!isListed(RACES, value)) return state;
      if (c.race === value) return state;
      if (c.race2 === value) return setToast(cloneState(state), "Расы не должны повторяться");
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const before = target.race;
      target.race = value;
      target.raceChoices[value] = (target.raceChoices[value] ?? 0) + 1;
      recordCombo(target);
      pushEvent(s, deps, `${target.name}: раса ${before} → ${value}`, target.id, "race", actorName(s));
      return s;
    }

    case "setRace2": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Смена расы заблокирована во время боя");
      }
      // Второй слот существует только при включённой Полукровке.
      if (!c.halfBlood) return state;
      if (typeof action.value !== "string") return state;
      const value = action.value.trim();
      if (value === "") {
        if (c.race2 === null) return state;
        const s = cloneState(state);
        const target = findChar(s, action.charId)!;
        target.race2 = null;
        recordCombo(target);
        pushEvent(s, deps, `${target.name}: вторая раса очищена`, target.id, "race", actorName(s));
        return s;
      }
      if (!isListed(RACES, value)) return state;
      if (c.race2 === value) return state;
      if (c.race === value) return setToast(cloneState(state), "Расы не должны повторяться");
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.race2 = value;
      target.raceChoices[value] = (target.raceChoices[value] ?? 0) + 1;
      recordCombo(target);
      pushEvent(s, deps, `${target.name}: вторая раса → ${value}`, target.id, "race", actorName(s));
      return s;
    }

    case "setClass": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Смена класса заблокирована во время боя");
      }
      if (typeof action.value !== "string") return state;
      const value = action.value.trim();
      if (!isListed(CLASSES, value)) return state;
      if (c.cls === value) return state;
      if (c.cls2 === value) return setToast(cloneState(state), "Классы не должны повторяться");
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const before = target.cls;
      target.cls = value;
      if (value !== NO_CLASS) {
        target.classChoices[value] = (target.classChoices[value] ?? 0) + 1;
      }
      recordCombo(target);
      pushEvent(s, deps, `${target.name}: класс ${before} → ${value}`, target.id, "class", actorName(s));
      return s;
    }

    case "setClass2": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Смена класса заблокирована во время боя");
      }
      // Второй слот существует только при включённом Суперманчкине.
      if (!c.superMunchkin) return state;
      if (typeof action.value !== "string") return state;
      const value = action.value.trim();
      if (value === "") {
        if (c.cls2 === null) return state;
        const s = cloneState(state);
        const target = findChar(s, action.charId)!;
        target.cls2 = null;
        recordCombo(target);
        pushEvent(s, deps, `${target.name}: второй класс очищен`, target.id, "class", actorName(s));
        return s;
      }
      if (!isListed(SECOND_CLASSES, value)) return state;
      if (c.cls2 === value) return state;
      if (c.cls === value) return setToast(cloneState(state), "Классы не должны повторяться");
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.cls2 = value;
      target.classChoices[value] = (target.classChoices[value] ?? 0) + 1;
      recordCombo(target);
      pushEvent(s, deps, `${target.name}: второй класс → ${value}`, target.id, "class", actorName(s));
      return s;
    }

    case "toggleHalfBlood": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Нельзя изменять во время боя");
      }
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.halfBlood = !target.halfBlood;
      const had = target.race2 !== null;
      if (!target.halfBlood) target.race2 = null;
      // Включение/выключение меняет активную конфигурацию даже без второго
      // значения; выключение с очисткой фиксируется одним событием комбинации.
      recordCombo(target);
      pushEvent(
        s,
        deps,
        `${target.name}: Полукровка ${target.halfBlood ? "включена" : "выключена"}${
          !target.halfBlood && had ? ", вторая раса очищена" : ""
        }`,
        target.id,
        "character",
        actorName(s),
      );
      return s;
    }

    case "toggleSuperMunchkin": {
      const c = findChar(state, action.charId);
      if (!c || !canEditIdentity(state, action.charId)) {
        return setToast(cloneState(state), "Нельзя изменять во время боя");
      }
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.superMunchkin = !target.superMunchkin;
      const had = target.cls2 !== null;
      if (!target.superMunchkin) target.cls2 = null;
      recordCombo(target);
      pushEvent(
        s,
        deps,
        `${target.name}: Суперманчкин ${target.superMunchkin ? "включён" : "выключен"}${
          !target.superMunchkin && had ? ", второй класс очищен" : ""
        }`,
        target.id,
        "character",
        actorName(s),
      );
      return s;
    }

    case "toggleCurse": {
      if (!canCurse(state, action.charId)) return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.cursed = !target.cursed;
      // Флаг отражает только актуальное наличие проклятия.
      // Полученные/брошенные проклятия считаются отдельными ручными событиями.
      pushEvent(s, deps, `${target.name}: проклятие ${target.cursed ? "отмечено" : "снято"}`, target.id, "curse", actorName(s));
      return s;
    }

    case "startBattle": {
      if (state.role !== "admin") return state;
      const hero = findChar(state, action.charId);
      if (!hero) return state;
      if (state.battle) return setToast(cloneState(state), "На комнату только один активный бой");

      if (action.power === undefined) {
        // Первый шаг без создания боя: сначала предупреждение о проклятии,
        // затем запрос силы первого монстра.
        const s = cloneState(state);
        s.modal = hero.cursed
          ? {
              kind: "curse-alert",
              text: `У персонажа ${hero.name} есть проклятие. Изучите карточку перед боем.`,
              charId: hero.id,
            }
          : { kind: "first-monster", charId: hero.id };
        return s;
      }

      const monsterPower = Math.round(action.power);
      if (!Number.isFinite(monsterPower) || monsterPower < 1) {
        return setToast(cloneState(state), "Введите силу монстра от 1");
      }
      // Если хост уже подтвердил проклятие в модалке первого шага,
      // не показываем ему тот же alert второй раз.
      const curseConfirmed =
        state.modal.kind === "first-monster" &&
        state.modal.charId === hero.id &&
        state.modal.curseConfirmed === true;

      const s = cloneState(state);
      s.timerRunning = false;
      s.timerLeft = s.settings.fightSeconds;
      s.curseAcks = [];
      s.battle = {
        id: deps.newId(),
        heroId: hero.id,
        helperId: null,
        monsters: [{ id: deps.newId(), name: "Монстр 1", power: monsterPower }],
        heroBonus: 0,
        heroDebuff: 0,
        monsterBonus: 0,
        monsterDebuff: 0,
        startedAt: deps.now(),
      };
      updateMaxPower(s, hero.id);
      pushEvent(s, deps, `Начат бой персонажа ${hero.name}`, hero.id, "battle");
      requestCurseAcks(s, deps, hero, "hero", curseConfirmed ? "admin" : null);
      s.screen = "battle";
      s.modal = { kind: "none" };
      syncCurseModal(s);
      return s;
    }

    case "addHelper": {
      if (state.role !== "admin" || !state.battle) return state;
      if (state.battle.helperId) return setToast(cloneState(state), "Помощник уже добавлен");
      if (action.charId === state.battle.heroId) return state;
      const helper = findChar(state, action.charId);
      if (!helper) return state;
      const s = cloneState(state);
      s.battle!.helperId = helper.id;
      updateMaxPower(s, helper.id);
      pushEvent(s, deps, `${helper.name} добавлен помощником`, helper.id, "battle");
      requestCurseAcks(s, deps, helper, "helper");
      s.modal = helper.cursed
        ? { kind: "curse-alert", text: `У помощника ${helper.name} есть проклятие. Изучите карточку перед боем.` }
        : { kind: "none" };
      syncCurseModal(s);
      return s;
    }

    case "removeHelper": {
      if (state.role !== "admin" || !state.battle) return state;
      const s = cloneState(state);
      s.battle!.helperId = null;
      pushEvent(s, deps, "Помощник убран из боя", "party", "battle");
      return s;
    }

    case "addMonster": {
      if (state.role !== "admin" || !state.battle) return state;
      const p = Math.round(action.power);
      if (!Number.isFinite(p) || p < 0) return setToast(cloneState(state), "Введите неотрицательную силу");
      const s = cloneState(state);
      const battle = s.battle!;
      battle.monsters.push({ id: deps.newId(), name: `Монстр ${battle.monsters.length + 1}`, power: p });
      pushEvent(s, deps, `Добавлен монстр с силой ${p}`, battle.heroId, "battle");
      s.modal = { kind: "none" };
      return s;
    }

    case "editMonster": {
      if (state.role !== "admin" || !state.battle) return state;
      const p = Math.round(action.power);
      if (!Number.isFinite(p) || p < 0) return state;
      const s = cloneState(state);
      const m = s.battle!.monsters.find((x) => x.id === action.id);
      if (m) {
        m.power = p;
        pushEvent(s, deps, `Изменена сила ${m.name}: ${p}`, s.battle!.heroId, "battle");
      }
      s.modal = { kind: "none" };
      return s;
    }

    case "removeMonster": {
      if (state.role !== "admin" || !state.battle) return state;
      const s = cloneState(state);
      s.battle!.monsters = s.battle!.monsters.filter((m) => m.id !== action.id);
      pushEvent(s, deps, "Монстр удалён из боя", "party", "battle");
      return s;
    }

    case "battleMod": {
      if (state.role !== "admin" || !state.battle) return state;
      const s = cloneState(state);
      const battle = s.battle!;
      battle[action.key] = Math.max(0, battle[action.key] + action.delta);
      // Боевые надбавки временные: личный максимум героя и помощника
      // считается отдельно, сила помощника герою не приписывается.
      updateMaxPower(s, battle.heroId);
      updateMaxPower(s, battle.helperId);
      pushEvent(s, deps, `Бой: ${action.key} → ${battle[action.key]}`, battle.heroId, "battle-mod");
      return s;
    }

    case "finishBattle": {
      if (state.role !== "admin" || !state.battle) return state;
      const s = cloneState(state);
      const battle = s.battle!;
      const hero = findChar(s, battle.heroId);
      if (hero) {
        hero.fights += 1;
        if (action.outcome === "win") hero.wins += 1;
        if (action.outcome === "loss") hero.losses += 1;
        if (action.outcome === "escape") hero.escapes += 1;
        if (action.outcome === "monsters-discarded") hero.otherOutcomes += 1;
        const delta = heroTotal(s, battle) - monsterTotal(battle);
        if (action.outcome === "win") {
          // Первая подтверждённая победа фиксирует перевес даже отрицательным,
          // дальше сохраняется наибольший подписанный перевес побед.
          hero.bestMargin = hero.wins === 1 ? delta : Math.max(hero.bestMargin, delta);
        }
        pushEvent(
          s,
          deps,
          `Бой ${hero.name}: ${OUTCOME_LABEL[action.outcome]}; разница сил ${delta >= 0 ? "+" : ""}${delta}`,
          hero.id,
          "battle",
        );
      }
      if (battle.helperId) {
        const helper = findChar(s, battle.helperId);
        if (helper) helper.assists += 1;
      }
      // Проклятие не снимается автоматически: его меняет только администратор.
      s.curseAcks = [];
      s.battle = null;
      s.timerRunning = false;
      s.timerLeft = s.settings.turnSeconds;
      s.modal = { kind: "none" };
      s.screen = "admin";
      setToast(s, "Бой завершён. Измените уровни вручную, если нужно.");
      return s;
    }

    case "markDead": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target.dead = !target.dead;
      pushEvent(s, deps, `${target.name}: ${target.dead ? "смерть" : "восстановлен"}`, target.id, "character");
      return s;
    }

    case "resetCharacter": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      const fresh = makeChar(target.id, target.name, target.profileId);
      // Игровые значения сбрасываются, статистика и история выбора сохраняются.
      s.characters[s.characters.indexOf(target)] = {
        ...fresh,
        maxPower: target.maxPower,
        fights: target.fights,
        wins: target.wins,
        losses: target.losses,
        escapes: target.escapes,
        otherOutcomes: target.otherOutcomes,
        assists: target.assists,
        stolenGood: target.stolenGood,
        stolenBad: target.stolenBad,
        cursesGot: target.cursesGot,
        cursesThrown: target.cursesThrown,
        bestMargin: target.bestMargin,
        raceChoices: target.raceChoices,
        classChoices: target.classChoices,
        comboChoices: target.comboChoices,
      };
      pushEvent(s, deps, `${target.name}: игровой прогресс сброшен`, target.id, "character");
      return s;
    }

    case "deleteCharacter": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      if (state.characters.length <= 1) {
        return setToast(cloneState(state), "Нельзя удалить последнего участника партии");
      }
      if (isBattleParticipant(state, action.charId)) {
        return setToast(cloneState(state), "Нельзя удалить участника активного боя");
      }
      const s = cloneState(state);
      // Удаление из комнаты не уничтожает профиль: участие и журнал
      // сохраняются в истории до фактического удаления персонажа.
      archiveParticipants(s, deps, [c]);
      s.characters = s.characters.filter((ch) => ch.id !== action.charId);
      s.adminIndex = 0;
      if (s.activeCharacterId === action.charId) s.activeCharacterId = s.characters[0]?.id ?? "";
      pushEvent(s, deps, `${c.name} удалён из партии`, c.id, "character");
      return s;
    }

    case "addParticipant": {
      if (state.role !== "admin") return state;
      const name = action.name.trim();
      if (!name) return setToast(cloneState(state), "Введите имя");
      const s = cloneState(state);
      const pid = deps.newId();
      s.profiles.push({ id: pid, name, plays: 0, wins: 0 });
      const c = makeChar(deps.newId(), name, pid);
      s.characters.push(c);
      pushEvent(s, deps, `Добавлен участник ${name}`, c.id, "party");
      s.modal = { kind: "none" };
      return s;
    }

    case "recordEvent": {
      const c = findChar(state, action.charId);
      if (!c || state.role !== "admin") return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      target[action.key] += 1;
      const label =
        action.key === "stolenGood"
          ? "удачная кража"
          : action.key === "stolenBad"
            ? "неудачная кража"
            : action.key === "cursesGot"
              ? "получено проклятие"
              : "брошено проклятие";
      pushEvent(s, deps, `${target.name}: ${label}`, target.id, "game-event");
      s.modal = { kind: "none" };
      return s;
    }

    case "recordTheft": {
      const c = findChar(state, action.charId);
      if (!c || !isThief(c)) return state;
      // Обычный игрок фиксирует воровство только за своего персонажа;
      // хост-администратор может отмечать любого Вора.
      if (state.role !== "admin" && c.profileId !== state.localPlayerId) return state;
      const s = cloneState(state);
      const target = findChar(s, action.charId)!;
      if (action.success) target.stolenGood += 1;
      else target.stolenBad += 1;
      const label = action.success ? "воровство — удачно" : "воровство — провал";
      pushEvent(s, deps, `${target.name}: ${label}`, target.id, "game-event");
      s.modal = { kind: "none" };
      return s;
    }

    case "rollDice": {
      const s = cloneState(state);
      const value = 1 + Math.floor(deps.random() * 6);
      const rollerId = action.rollerId?.trim() || s.localPlayerId;
      // Партия может быть пустой — бросок всё равно безопасен.
      const actor: SessionCharacter | undefined =
        s.characters.find((c) => c.profileId === rollerId) ?? currentChar(s);
      s.diceValue = value;
      s.diceRoll = { id: deps.newId(), value, rollerId };
      pushEvent(s, deps, `Бросок d6: ${value}`, actor?.id ?? "party", "dice", actor?.name ?? actorName(s));
      setToast(s, `Кубик d6: выпало ${value}`);
      return s;
    }

    case "dismissDice": {
      // Закрывается только показанный сейчас бросок. Запись в журнале
      // остаётся: закрытие оверлея не является событием партии.
      if (!state.diceRoll || state.diceRoll.id !== action.rollId) return state;
      const s = cloneState(state);
      s.diceRoll = null;
      return s;
    }

    case "toggleTimer": {
      if (state.role !== "admin") return state;
      const s = cloneState(state);
      s.timerRunning = !s.timerRunning;
      pushEvent(s, deps, s.timerRunning ? "Таймер запущен" : "Таймер приостановлен", "party", "timer");
      return s;
    }

    case "extendTimer": {
      if (state.role !== "admin") return state;
      const s = cloneState(state);
      s.timerLeft += 30;
      pushEvent(s, deps, "Таймер продлён на 30 секунд", "party", "timer");
      return s;
    }

    case "stopTimer": {
      if (state.role !== "admin") return state;
      if (!state.timerRunning && state.timerLeft <= 0) return state;
      const s = cloneState(state);
      s.timerRunning = false;
      s.timerLeft = 0;
      // Остановка таймера — только действие хоста: бой и его исход не меняются.
      pushEvent(s, deps, "Таймер завершён вручную", "party", "timer");
      return s;
    }

    case "resetTimer": {
      if (state.role !== "admin") return state;
      const target = action.kind === "fight" ? state.settings.fightSeconds : state.settings.turnSeconds;
      if (!state.timerRunning && state.timerLeft === target) return state;
      const s = cloneState(state);
      s.timerRunning = false;
      s.timerLeft = target;
      pushEvent(s, deps, `Таймер сброшен: ${action.kind === "fight" ? "бой" : "ход"}`, "party", "timer");
      return s;
    }

    case "tickTimer": {
      if (state.role !== "admin" || !state.timerRunning || state.timerLeft <= 0) return state;
      const s = cloneState(state);
      s.timerLeft -= 1;
      if (s.timerLeft === 0) {
        s.timerRunning = false;
        pushEvent(s, deps, "Таймер завершён", "party", "timer");
      }
      return s;
    }

    case "openModal": {
      const s = cloneState(state);
      s.modal = action.modal;
      return s;
    }

    case "closeModal": {
      const s = cloneState(state);
      s.modal = { kind: "none" };
      syncCurseModal(s);
      return s;
    }

    case "ackCurse": {
      const ack = (state.curseAcks ?? []).find((item) => item.id === action.ackId);
      if (!ack || ack.acknowledged) return state;
      const s = cloneState(state);
      if (!Array.isArray(s.curseAcks)) s.curseAcks = [];
      const target = s.curseAcks.find((item) => item.id === action.ackId)!;
      target.acknowledged = true;
      if (s.role === "admin" && target.ownerProfileId === s.localPlayerId) {
        // Хост играет этим персонажем: старые сохранения с парой подтверждений
        // тоже закрываются одним нажатием, чужие записи остаются нетронутыми.
        s.curseAcks = s.curseAcks.filter(
          (item) =>
            item.battleKey !== target.battleKey ||
            item.charId !== target.charId ||
            item.ownerProfileId !== target.ownerProfileId,
        );
      }
      syncCurseModal(s);
      return s;
    }

    case "clearToast": {
      if (!state.toast) return state;
      const s = cloneState(state);
      s.toast = "";
      return s;
    }

    case "toast": {
      const s = cloneState(state);
      s.toast = action.text;
      return s;
    }

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Фабрики действий — удобная типизированная обёртка для экранов и тестов.
// ---------------------------------------------------------------------------

export const action = {
  go: (screen: ScreenId): Action => ({ type: "go", screen }),
  openProfile: (profileId: string): Action => ({ type: "openProfile", profileId }),
  openCharacter: (charId: string): Action => ({ type: "openCharacter", charId }),
  createProfile: (name: string): Action => ({ type: "createProfile", name }),
  joinRoom: (profileId: string, roomCode?: string, playerName?: string): Action =>
    playerName === undefined
      ? { type: "joinRoom", profileId, roomCode }
      : { type: "joinRoom", profileId, roomCode, playerName },
  createRoom: (hostName?: string): Action =>
    hostName === undefined ? { type: "createRoom" } : { type: "createRoom", hostName },
  resetParty: (): Action => ({ type: "reset-party" } as unknown as Action),
  deleteParty: (): Action => ({ type: "delete-party" } as unknown as Action),
  startParty: (): Action => ({ type: "startParty" }),
  setRole: (role: Role): Action => ({ type: "setRole", role }),
  setEpic: (epic: boolean): Action => ({ type: "setEpic", epic }),
  setWinLevel: (level: number): Action => ({ type: "setWinLevel", level }),
  toggleTimerSetting: (kind: TimerKind): Action => ({ type: "toggleTimerSetting", kind }),
  setTimerSeconds: (kind: TimerKind, seconds: number): Action => ({ type: "setTimerSeconds", kind, seconds }),
  setProfileTab: (tab: ProfileTab): Action => ({ type: "setProfileTab", tab }),
  setStatsTab: (tab: StatsTab): Action => ({ type: "setStatsTab", tab }),
  setRulesQuery: (query: string): Action => ({ type: "setRulesQuery", query }),
  nextAdmin: (): Action => ({ type: "nextAdmin" }),
  prevAdmin: (): Action => ({ type: "prevAdmin" }),
  stepLevel: (charId: string, delta: number): Action => ({ type: "stepLevel", charId, delta }),
  stepBonus: (charId: string, delta: number): Action => ({ type: "stepBonus", charId, delta }),
  setLevel: (charId: string, value: number): Action => ({ type: "setLevel", charId, value }),
  setBonus: (charId: string, value: number): Action => ({ type: "setBonus", charId, value }),
  setGender: (charId: string, gender: Gender): Action => ({ type: "setGender", charId, gender }),
  setRace: (charId: string, value: string): Action => ({ type: "setRace", charId, value }),
  setRace2: (charId: string, value: string): Action => ({ type: "setRace2", charId, value }),
  setClass: (charId: string, value: string): Action => ({ type: "setClass", charId, value }),
  setClass2: (charId: string, value: string): Action => ({ type: "setClass2", charId, value }),
  toggleHalfBlood: (charId: string): Action => ({ type: "toggleHalfBlood", charId }),
  toggleSuperMunchkin: (charId: string): Action => ({ type: "toggleSuperMunchkin", charId }),
  toggleCurse: (charId: string): Action => ({ type: "toggleCurse", charId }),
  startBattle: (charId: string, power?: number): Action =>
    power === undefined
      ? { type: "startBattle", charId }
      : { type: "startBattle", charId, power },
  openFinishPartyModal: (): Action => ({ type: "openFinishPartyModal" }),
  finishParty: (
    winnerIds: string[],
    options: { winnerNames?: string[]; confirmedByHost?: boolean } = {},
  ): Action => ({
    type: "finishParty",
    winnerIds,
    ...(options.winnerNames ? { winnerNames: options.winnerNames } : {}),
    ...(options.confirmedByHost ? { confirmedByHost: true } : {}),
  }),
  addHelper: (charId: string): Action => ({ type: "addHelper", charId }),
  removeHelper: (): Action => ({ type: "removeHelper" }),
  addMonster: (power: number): Action => ({ type: "addMonster", power }),
  editMonster: (id: string, power: number): Action => ({ type: "editMonster", id, power }),
  removeMonster: (id: string): Action => ({ type: "removeMonster", id }),
  battleMod: (key: BattleModKey, delta: number): Action => ({ type: "battleMod", key, delta }),
  finishBattle: (outcome: Outcome): Action => ({ type: "finishBattle", outcome }),
  markDead: (charId: string): Action => ({ type: "markDead", charId }),
  resetCharacter: (charId: string): Action => ({ type: "resetCharacter", charId }),
  deleteCharacter: (charId: string): Action => ({ type: "deleteCharacter", charId }),
  addParticipant: (name: string): Action => ({ type: "addParticipant", name }),
  recordEvent: (key: RareEventKey, charId: string): Action => ({ type: "recordEvent", key, charId }),
  recordTheft: (charId: string, success: boolean): Action => ({ type: "recordTheft", charId, success }),
  rollDice: (rollerId?: string): Action => ({ type: "rollDice", rollerId }),
  dismissDice: (rollId: string): Action => ({ type: "dismissDice", rollId }),
  toggleTimer: (): Action => ({ type: "toggleTimer" }),
  extendTimer: (): Action => ({ type: "extendTimer" }),
  stopTimer: (): Action => ({ type: "stopTimer" }),
  resetTimer: (kind: TimerKind): Action => ({ type: "resetTimer", kind }),
  tickTimer: (): Action => ({ type: "tickTimer" }),
  openModal: (modal: ModalState): Action => ({ type: "openModal", modal }),
  closeModal: (): Action => ({ type: "closeModal" }),
  ackCurse: (ackId: string): Action => ({ type: "ackCurse", ackId }),
  clearToast: (): Action => ({ type: "clearToast" }),
  toast: (text: string): Action => ({ type: "toast", text }),
};

// battleDelta реэкспортируется для экранов и тестов.
export { battleDelta };
