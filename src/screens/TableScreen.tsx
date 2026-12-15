import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  currentChar,
  formatTimer,
  heroTotal,
  isBattleParticipant,
  isThief,
  monsterTotal,
  power,
} from "../model/state";
import type { SessionCharacter } from "../model/types";
import { charDetail } from "./shared";
import {
  BookIcon,
  ChevronRightIcon,
  ClockIcon,
  CrownIcon,
  CurseIcon,
  FemaleIcon,
  GearIcon,
  LevelIcon,
  MaleIcon,
  MinusIcon,
  ParchmentCard,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PowerIcon,
  ScrollIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernButton,
  TavernDiceBar,
  TavernShell,
  TavernTopBar,
  UsersIcon,
} from "../components/tavern";

function formatSignedBonus(bonus: number): string {
  return bonus >= 0 ? `+${bonus}` : `${bonus}`;
}

function GenderGlyph({ gender }: { gender: SessionCharacter["gender"] }) {
  if (gender === "Мужской") return <MaleIcon size={15} />;
  if (gender === "Женский") return <FemaleIcon size={15} />;
  return null;
}

export function TableScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const isAdmin = state.role === "admin";

  const myChar =
    state.characters.find((c) => c.profileId === state.localPlayerId) ??
    (state.characters.length > 0 ? currentChar(state) : undefined);

  const otherChars = myChar
    ? state.characters.filter((c) => c.id !== myChar.id)
    : state.characters;

  const myInBattle = myChar ? isBattleParticipant(state, myChar.id) : false;
  const hasAnyTimer = state.settings.turnTimer || state.settings.fightTimer;

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-table">
        <TavernTopBar
          title={state.roomCode ? `Партия · ${state.roomCode}` : "Партия"}
          subtitle={`${state.settings.epic ? "Эпическая" : "Обычная"} · цель ${state.settings.winLevel} ур.`}
          onBack={() => dispatch(action.go("home"))}
          rightSlot={
            state.battle ? (
              <button
                type="button"
                className="tavern-topbar-action"
                aria-label="Вернуться в бой"
                onClick={() => dispatch(action.go("battle"))}
              >
                <SwordsIcon size={20} />
              </button>
            ) : undefined
          }
        >
          {hasAnyTimer && (
            <div className="tavern-table-timer-bar">
              <div className="tavern-table-timer-info">
                <ClockIcon size={16} />
                <span className="tavern-table-timer-value">{formatTimer(state.timerLeft)}</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className="tavern-table-timer-btn"
                  aria-label={state.timerRunning ? "Пауза таймера" : "Старт таймера"}
                  onClick={() => dispatch(action.toggleTimer())}
                >
                  {state.timerRunning ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                  <span>{state.timerRunning ? "Пауза" : "Старт"}</span>
                </button>
              )}
            </div>
          )}
        </TavernTopBar>

        <div className="tavern-table-stack">
          {state.battle && (
            <ParchmentCard className="tavern-table-battle-card">
              <div className="tavern-table-battle-row">
                <SwordsIcon size={18} className="tavern-table-battle-icon" />
                <span>
                  Идёт активный бой: игроки {heroTotal(state, state.battle)} ·{" "}
                  {state.battle.monsters.length === 1
                    ? "бой с монстром силой"
                    : "бой с монстрами силой"}{" "}
                  {monsterTotal(state.battle)}
                </span>
              </div>
              <TavernButton
                variant="primary"
                size="action"
                onClick={() => dispatch(action.go("battle"))}
              >
                Вернуться в бой
              </TavernButton>
            </ParchmentCard>
          )}

          {myChar && (
            <ParchmentCard title="Ваш герой">
              <div className="tavern-table-hero-head">
                <span className="tavern-table-hero-name">{myChar.name}</span>
                <div className="tavern-table-badges">
                  {isAdmin && (
                    <span className="tavern-lobby-badge tavern-lobby-badge--host">
                      <CrownIcon size={15} />
                      <span>Хост</span>
                    </span>
                  )}
                  <span className="tavern-lobby-badge tavern-lobby-badge--self">Вы</span>
                  {myChar.cursed && (
                    <span className="tavern-table-badge-curse">
                      <CurseIcon size={15} />
                      <span>Проклят</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="tavern-stat-pair">
                <div
                  className="tavern-power-hero tavern-power-hero--level"
                  data-testid="hero-level-badge"
                  aria-label={`Уровень ${myChar.level}`}
                >
                  <div className="tavern-power-hero-val">
                    <LevelIcon size={22} className="tavern-power-icon" />
                    <span className="tavern-power-num">{myChar.level}</span>
                  </div>
                  <span className="tavern-power-label">Уровень</span>
                </div>
                <div
                  className="tavern-power-hero"
                  data-testid="hero-power-badge"
                  aria-label={`Общая сила ${power(myChar)}`}
                >
                  <div className="tavern-power-hero-val">
                    <PowerIcon size={22} className="tavern-power-icon" />
                    <span className="tavern-power-num">{power(myChar)}</span>
                  </div>
                  <span className="tavern-power-label">Общая сила</span>
                </div>
              </div>

              <div className="tavern-power-sub">
                <span>Бонус {formatSignedBonus(myChar.bonus)}</span>
                <span>·</span>
                <span>Цель {state.settings.winLevel} ур.</span>
              </div>

              <div className="tavern-table-traits">
                <GenderGlyph gender={myChar.gender} />
                <span>{charDetail(myChar)}</span>
              </div>

              {isAdmin ? (
                <div className="tavern-table-admin-controls">
                  <div className="tavern-table-steppers">
                    <div className="tavern-table-mini-stepper" role="group" aria-label={`Уровень: ${myChar.name}`}>
                      <span className="tavern-table-mini-label">Уровень</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Уровень"
                          disabled={myChar.level <= 1}
                          onClick={() => dispatch(action.stepLevel(myChar.id, -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">{myChar.level}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Уровень"
                          onClick={() => dispatch(action.stepLevel(myChar.id, 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="tavern-table-mini-stepper" role="group" aria-label={`Бонус: ${myChar.name}`}>
                      <span className="tavern-table-mini-label">Бонус</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Бонус"
                          onClick={() => dispatch(action.stepBonus(myChar.id, -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">{formatSignedBonus(myChar.bonus)}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Бонус"
                          onClick={() => dispatch(action.stepBonus(myChar.id, 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="tavern-table-action-row">
                    <button
                      type="button"
                      className={`tavern-table-chip-btn${myChar.cursed ? " tavern-table-chip-btn--active" : ""}`}
                      aria-pressed={myChar.cursed}
                      onClick={() => dispatch(action.toggleCurse(myChar.id))}
                    >
                      <CurseIcon size={16} />
                      <span>Проклятие</span>
                    </button>
                    <button
                      type="button"
                      className="tavern-table-chip-btn"
                      onClick={() => dispatch(action.openCharacter(myChar.id))}
                    >
                      <span>Карточка</span>
                      <ChevronRightIcon size={16} />
                    </button>
                  </div>

                  {isThief(myChar) && (
                    <button
                      type="button"
                      className="tavern-table-chip-btn tavern-table-chip-btn--full"
                      onClick={() => dispatch(action.openModal({ kind: "theft", charId: myChar.id }))}
                    >
                      <span>Воровство</span>
                    </button>
                  )}

                  {!state.battle && (
                    <TavernButton
                      variant="primary"
                      size="action"
                      icon={<SwordsIcon size={20} />}
                      disabled={myChar.dead}
                      onClick={() => dispatch(action.startBattle(myChar.id))}
                    >
                      Начать бой
                    </TavernButton>
                  )}
                </div>
              ) : (
                <div className="tavern-table-player-actions">
                  {isThief(myChar) && (
                    <button
                      type="button"
                      className="tavern-table-chip-btn tavern-table-chip-btn--full"
                      onClick={() => dispatch(action.openModal({ kind: "theft", charId: myChar.id }))}
                    >
                      <span>Воровство</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="tavern-table-chip-btn tavern-table-chip-btn--full"
                    disabled={myInBattle}
                    onClick={() => dispatch(action.openCharacter(myChar.id))}
                  >
                    <span>Настроить пол, расу и класс</span>
                    <ChevronRightIcon size={16} />
                  </button>
                  {myInBattle && (
                    <p className="tavern-table-note">
                      Менять пол, расу и класс можно только вне боя.
                    </p>
                  )}
                </div>
              )}
            </ParchmentCard>
          )}

          <ParchmentCard title={`Стол (${otherChars.length})`}>
            {otherChars.length === 0 ? (
              <p className="tavern-table-empty">Других участников пока нет.</p>
            ) : (
              <ul className="tavern-table-list">
                {otherChars.map((c) => (
                  <li key={c.id} className="tavern-table-member">
                    <div className="tavern-table-member-head">
                      <div className="tavern-table-member-meta-col">
                        <div className="tavern-table-member-title">
                          <span className="tavern-table-member-name">{c.name}</span>
                          {c.cursed && (
                            <span className="tavern-table-badge-curse">
                              <CurseIcon size={15} />
                              <span>Проклят</span>
                            </span>
                          )}
                        </div>
                        <span className="tavern-power-sub">
                          Бон. {formatSignedBonus(c.bonus)}
                        </span>
                      </div>
                      <div className="tavern-stat-pills">
                        <span
                          className="tavern-power-pill tavern-power-pill--level"
                          aria-label={`Уровень ${c.level}`}
                        >
                          <LevelIcon size={15} />
                          <strong>{c.level}</strong>
                        </span>
                        <span className="tavern-power-pill" aria-label={`Сила ${power(c)}`}>
                          <PowerIcon size={16} />
                          <strong>{power(c)}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="tavern-table-traits">
                      <GenderGlyph gender={c.gender} />
                      <span>{charDetail(c)}</span>
                    </div>

                    {isAdmin && (
                      <div className="tavern-table-member-controls">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Уменьшить уровень: ${c.name}`}
                          disabled={c.level <= 1}
                          onClick={() => dispatch(action.stepLevel(c.id, -1))}
                        >
                          <MinusIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Увеличить уровень: ${c.name}`}
                          onClick={() => dispatch(action.stepLevel(c.id, 1))}
                        >
                          <PlusIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Уменьшить бонус: ${c.name}`}
                          onClick={() => dispatch(action.stepBonus(c.id, -1))}
                        >
                          −Б
                        </button>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Увеличить бонус: ${c.name}`}
                          onClick={() => dispatch(action.stepBonus(c.id, 1))}
                        >
                          +Б
                        </button>
                        <button
                          type="button"
                          className={`tavern-table-step-btn${c.cursed ? " tavern-table-step-btn--active" : ""}`}
                          aria-label={`Проклятие: ${c.name}`}
                          aria-pressed={c.cursed}
                          onClick={() => dispatch(action.toggleCurse(c.id))}
                        >
                          <CurseIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Начать бой: ${c.name}`}
                          disabled={c.dead || !!state.battle}
                          onClick={() => dispatch(action.startBattle(c.id))}
                        >
                          <SwordsIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label={`Открыть карточку: ${c.name}`}
                          onClick={() => dispatch(action.openCharacter(c.id))}
                        >
                          <ChevronRightIcon size={16} />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </ParchmentCard>
        </div>
      </TavernShell>

      <footer className="tavern-table-footer">
        <TavernDiceBar
          lastRoll={state.diceValue}
          onRoll={() => dispatch(action.rollDice())}
        />

        <TavernBottomNav
          items={[
            {
              id: "table",
              label: "Стол",
              icon: <UsersIcon size={20} />,
              active: true,
              onClick: () => {},
            },
            {
              id: "battle",
              label: "Бой",
              icon: <SwordsIcon size={20} />,
              badge: state.battle ? "⚔" : undefined,
              onClick: () => dispatch(action.go("battle")),
            },
            {
              id: "journal",
              label: "Журнал",
              icon: <ScrollIcon size={20} />,
              onClick: () => dispatch(action.go("journal")),
            },
            {
              id: "rules",
              label: "Справочник",
              icon: <BookIcon size={20} />,
              onClick: () => dispatch(action.go("rules")),
            },
            {
              id: "settings",
              label: "Настройки",
              icon: <GearIcon size={20} />,
              onClick: () => dispatch(action.go("settings")),
            },
          ]}
        />
      </footer>
    </div>
  );
}
