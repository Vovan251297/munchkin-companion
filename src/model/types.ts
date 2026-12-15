// Доменная модель Munchkin Companion (v0.3).
// Чистые типы состояния партии, персонажей и действий. Без привязки к React и представлению.
import type { SessionHistory } from "./history";

export type Gender = "Мужской" | "Женский" | "Не выбран";
export type Role = "admin" | "player";
/** Исход боя. `monsters-discarded` — монстров сбросили/очаровали/убрали из боя. */
export type BattleOutcome = "win" | "loss" | "escape" | "monsters-discarded";
/** Исторический алиас BattleOutcome для существующих экранов и тестов. */
export type Outcome = BattleOutcome;

export type ScreenId =
  | "home"
  | "new-character"
  | "join"
  | "create-party"
  | "lobby"
  | "player"
  | "admin"
  | "character"
  | "battle"
  | "journal"
  | "stats"
  | "rules"
  | "settings";

export type StatsTab = "party" | "all";
export type ProfileTab = "main" | "stats";
export type BattleModKey = "heroBonus" | "heroDebuff" | "monsterBonus" | "monsterDebuff";
export type TimerKind = "turn" | "fight";
export type RareEventKey = "stolenGood" | "stolenBad" | "cursesThrown" | "cursesGot";

/** Постоянный профиль игрока (переживает любые партии). */
export interface CharacterProfile {
  id: string;
  name: string;
  plays: number;
  wins: number;
}

/**
 * Участие персонажа в конкретной партии.
 * Стартовое состояние: человек, уровень 1, бонус 0, без класса/расы-2,
 * без проклятий, без Суперманчкина и Полукровки.
 */
export interface SessionCharacter {
  id: string;
  profileId: string;
  name: string;
  level: number;
  bonus: number;
  gender: Gender;
  /** Раса 1 (единственная, когда Полукровка выключена). */
  race: string;
  /** Раса 2 — появляется только при включённой Полукровке, пустая до выбора. */
  race2: string | null;
  /** Класс 1 (единственный, когда Суперманчкин выключен). */
  cls: string;
  /** Класс 2 — появляется только при включённом Суперманчкине, пустой до выбора. */
  cls2: string | null;
  halfBlood: boolean;
  superMunchkin: boolean;
  /** Ручной статус проклятия; снимается только администратором. */
  cursed: boolean;
  dead: boolean;
  // Статистика участия в партии.
  maxPower: number;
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
  bestMargin: number;
  raceChoices: Record<string, number>;
  classChoices: Record<string, number>;
  comboChoices: Record<string, number>;
}

export interface Monster {
  id: string;
  name: string;
  power: number;
}

export interface Battle {
  /** Уникальный id боя: по его смене клиенты один раз переходят на экран боя. */
  id: string;
  heroId: string;
  helperId: string | null;
  monsters: Monster[];
  heroBonus: number;
  heroDebuff: number;
  monsterBonus: number;
  monsterDebuff: number;
  startedAt: number;
}

/**
 * Ожидание сознательного подтверждения проклятия конкретным зрителем.
 * Админ и владелец персонажа подтверждают независимо друг от друга.
 */
export interface CurseAck {
  id: string;
  /** Ключ боя: герой + время старта, чтобы старые подтверждения не влияли на новый бой. */
  battleKey: string;
  charId: string;
  ownerProfileId: string;
  participant: "hero" | "helper";
  audience: "admin" | "owner";
  acknowledged: boolean;
}

export interface EventRecord {
  id: string;
  time: number;
  label: string;
  actor: string;
  entity: string;
  kind: string;
}

/**
 * Активный показ броска d6 в комнате. Живёт до закрытия бросившим игроком;
 * `id` отличает повторный бросок с тем же значением, `rollerId` — владельца.
 */
export interface DiceRoll {
  id: string;
  value: number;
  rollerId: string;
}

/** Партия всегда локальная: общий Wi-Fi или точка доступа хоста. */
export interface PartySettings {
  epic: boolean;
  winLevel: number;
  turnTimer: boolean;
  fightTimer: boolean;
  turnSeconds: number;
  fightSeconds: number;
}

export type ModalState =
  | { kind: "none" }
  | { kind: "monster"; editId: string | null }
  | { kind: "helper" }
  | { kind: "result" }
  | { kind: "action"; action: "reset" | "delete"; charId: string }
  | { kind: "game-event"; charId: string }
  | { kind: "theft"; charId: string }
  | { kind: "new-participant" }
  | { kind: "first-monster"; charId: string; curseConfirmed?: boolean }
  | { kind: "curse-alert"; text: string; charId?: string }
  | {
      kind: "finish-party";
      /** Кого отметить по умолчанию: игроки с максимальным уровнем или достигший winLevel. */
      suggestedWinnerIds: string[];
      /** true, если модалка открыта автоматически при пересечении winLevel. */
      triggeredByWinLevel: boolean;
    }
  | {
      kind: "party-finished";
      winnerNames: string[];
      roomSummary: PartyRoomSummary;
    };

/** Итоговая сводка завершённой партии для модалки результата. */
export interface PartyRoomSummary {
  roomCode: string;
  participants: number;
  battles: number;
}

export interface GameState {
  screen: ScreenId;
  role: Role;
  /** Постоянный UUID локального игрока на этом устройстве. */
  localPlayerId: string;
  /** Последнее успешно подтверждённое имя; "" до первого входа или создания партии. */
  lastUsedName: string;
  selectedProfileId: string;
  profiles: CharacterProfile[];
  characters: SessionCharacter[];
  /** Завершённые участия по постоянным профилям; переживает новые комнаты. */
  history: SessionHistory;
  adminIndex: number;
  activeCharacterId: string;
  settings: PartySettings;
  roomCode: string;
  partyStarted: boolean;
  battle: Battle | null;
  curseAcks: CurseAck[];
  events: EventRecord[];
  toast: string;
  statsTab: StatsTab;
  profileTab: ProfileTab;
  rulesQuery: string;
  diceValue: number | null;
  /** Активный показ броска: закрывается бросившим и синхронизируется по LAN. */
  diceRoll: DiceRoll | null;
  timerRunning: boolean;
  timerLeft: number;
  modal: ModalState;
}

export type Action =
  | { type: "go"; screen: ScreenId }
  | { type: "openProfile"; profileId: string }
  | { type: "openCharacter"; charId: string }
  | { type: "createProfile"; name: string }
  | { type: "joinRoom"; profileId: string; roomCode?: string; playerName?: string }
  | { type: "createRoom"; hostName?: string }
  | { type: "startParty" }
  | { type: "setRole"; role: Role }
  | { type: "setEpic"; epic: boolean }
  | { type: "setWinLevel"; level: number }
  | { type: "toggleTimerSetting"; kind: TimerKind }
  | { type: "setTimerSeconds"; kind: TimerKind; seconds: number }
  | { type: "setProfileTab"; tab: ProfileTab }
  | { type: "setStatsTab"; tab: StatsTab }
  | { type: "setRulesQuery"; query: string }
  | { type: "nextAdmin" }
  | { type: "prevAdmin" }
  | { type: "stepLevel"; charId: string; delta: number }
  | { type: "stepBonus"; charId: string; delta: number }
  | { type: "setLevel"; charId: string; value: number }
  | { type: "setBonus"; charId: string; value: number }
  | { type: "setGender"; charId: string; gender: Gender }
  | { type: "setRace"; charId: string; value: string }
  | { type: "setRace2"; charId: string; value: string }
  | { type: "setClass"; charId: string; value: string }
  | { type: "setClass2"; charId: string; value: string }
  | { type: "toggleHalfBlood"; charId: string }
  | { type: "toggleSuperMunchkin"; charId: string }
  | { type: "toggleCurse"; charId: string }
  | { type: "startBattle"; charId: string; power?: number }
  | { type: "addHelper"; charId: string }
  | { type: "removeHelper" }
  | { type: "addMonster"; power: number }
  | { type: "editMonster"; id: string; power: number }
  | { type: "removeMonster"; id: string }
  | { type: "battleMod"; key: BattleModKey; delta: number }
  | { type: "finishBattle"; outcome: Outcome }
  | { type: "openFinishPartyModal" }
  | {
      type: "finishParty";
      winnerIds: string[];
      /** Имена из пакета хоста: нужны клиенту, если его снимок комнаты устарел. */
      winnerNames?: string[];
      /** Подтверждение хоста по LAN: клиент применяет завершение локально. */
      confirmedByHost?: boolean;
    }
  | { type: "markDead"; charId: string }
  | { type: "resetCharacter"; charId: string }
  | { type: "deleteCharacter"; charId: string }
  | { type: "addParticipant"; name: string }
  | { type: "recordEvent"; key: RareEventKey; charId: string }
  | { type: "recordTheft"; charId: string; success: boolean }
  | { type: "rollDice"; rollerId?: string }
  | { type: "dismissDice"; rollId: string }
  | { type: "toggleTimer" }
  | { type: "extendTimer" }
  | { type: "stopTimer" }
  | { type: "resetTimer"; kind: TimerKind }
  | { type: "tickTimer" }
  | { type: "openModal"; modal: ModalState }
  | { type: "closeModal" }
  | { type: "ackCurse"; ackId: string }
  | { type: "clearToast" }
  | { type: "toast"; text: string };
