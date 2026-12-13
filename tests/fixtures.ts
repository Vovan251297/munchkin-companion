import type { CharacterProfile, GameState, SessionCharacter } from "../src/model/types";
import { defaultSettings, generatePlayerId, makeChar } from "../src/model/state";

function sampleProfiles(): CharacterProfile[] {
  return [
    { id: "p1", name: "Гимли", plays: 12, wins: 4 },
    { id: "p2", name: "Лютик", plays: 8, wins: 3 },
    { id: "p3", name: "Молния", plays: 5, wins: 1 },
    { id: "p4", name: "Бруно", plays: 3, wins: 1 },
  ];
}

function sampleCharacters(): SessionCharacter[] {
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
    race: "Человек",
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
    race: "Человек",
    cls: "Клирик",
    maxPower: 15,
    fights: 5,
    wins: 2,
  });

  return [a, b, c, d];
}

/** Тестовая демо-партия: готовые профили/персонажи/события для сценариев. */
export function createDemoState(now: number = Date.now()): GameState {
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
    events: [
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
    ],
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
