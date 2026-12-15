import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  currentChar,
  findChar,
  formatTimer,
  heroTotal,
  monsterTotal,
  personalBattlePower,
  power,
} from "../model/state";
import { charDetail } from "./shared";
import {
  BookIcon,
  ClockIcon,
  CloseIcon,
  CrownIcon,
  CurseIcon,
  GearIcon,
  HelperIcon,
  HeroIcon,
  LanStatusBanner,
  LevelIcon,
  MinusIcon,
  MonsterIcon,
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
import { useSafeLan } from "../net";

function formatDelta(h: number, m: number): string {
  const diff = h - m;
  if (diff > 0) return `+${diff}`;
  if (diff < 0) return `−${Math.abs(diff)}`;
  return "0";
}

export function BattleScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const lan = useSafeLan();
  const admin = state.role === "admin";
  const tableScreen = admin ? "admin" : "player";

  const b = state.battle;
  const h = b ? heroTotal(state, b) : 0;
  const m = b ? monsterTotal(b) : 0;

  const hero = b ? findChar(state, b.heroId) : undefined;
  const helper = b?.helperId ? findChar(state, b.helperId) : undefined;
  const me =
    state.characters.find((c) => c.profileId === state.localPlayerId) ??
    (state.characters.length > 0 ? currentChar(state) : undefined);

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-battle">
        <TavernTopBar
          title="Бой"
          subtitle={b ? `Игроки ${h} : ${m} Монстры` : "Нет активного боя"}
          onBack={() => dispatch(action.go(tableScreen))}
        >
          {state.settings.fightTimer && (
            <div className="tavern-table-timer-bar">
              <div className="tavern-table-timer-info">
                <ClockIcon size={16} />
                <span className="tavern-table-timer-value" data-testid="timer-value">
                  {formatTimer(state.timerLeft)}
                </span>
              </div>
              {admin && (
                <div className="tavern-battle-timer-actions">
                  <button
                    type="button"
                    className="tavern-table-timer-btn"
                    aria-label={state.timerRunning ? "Пауза таймера" : "Старт таймера"}
                    onClick={() => dispatch(action.toggleTimer())}
                  >
                    {state.timerRunning ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                    <span>{state.timerRunning ? "Пауза" : "Старт"}</span>
                  </button>
                  <button
                    type="button"
                    className="tavern-table-timer-btn"
                    aria-label="Продлить таймер на 30 секунд"
                    onClick={() => dispatch(action.extendTimer())}
                  >
                    +30 с
                  </button>
                  <button
                    type="button"
                    className="tavern-table-timer-btn"
                    aria-label="Завершить таймер"
                    onClick={() => dispatch(action.stopTimer())}
                  >
                    Сброс
                  </button>
                </div>
              )}
            </div>
          )}
        </TavernTopBar>

        <LanStatusBanner
          active={lan.mode !== "offline"}
          isClient={lan.mode === "client"}
          status={lan.status}
          onResync={() => lan.requestSync()}
        />

        <div className="tavern-battle-stack">
          {!b ? (
            <ParchmentCard title="Бой не идёт">
              <p className="tavern-table-note">
                Начните бой с экрана стола, выбрав героя.
              </p>
              <TavernButton
                variant="parchment"
                size="action"
                onClick={() => dispatch(action.go(tableScreen))}
              >
                Вернуться к столу
              </TavernButton>
            </ParchmentCard>
          ) : (
            <>
              <ParchmentCard className="tavern-battle-scoreboard">
                <div className="tavern-battle-score-grid">
                  <div className="tavern-battle-score-side">
                    <span className="tavern-battle-score-label">
                      <HeroIcon size={20} />
                      <span>Игроки</span>
                    </span>
                    <span className="tavern-battle-score-val">
                      <PowerIcon size={22} />
                      <strong>{h}</strong>
                    </span>
                  </div>

                  <div className="tavern-battle-delta-wrap">
                    <span className="tavern-battle-delta-caption">Разница</span>
                    <span className="tavern-battle-delta" data-testid="delta-value">
                      {formatDelta(h, m)}
                    </span>
                  </div>

                  <div className="tavern-battle-score-side tavern-battle-score-side--right">
                    <span className="tavern-battle-score-label">
                      <span>Монстры</span>
                      <MonsterIcon size={20} />
                    </span>
                    <span className="tavern-battle-score-val">
                      <PowerIcon size={22} />
                      <strong>{m}</strong>
                    </span>
                  </div>
                </div>
              </ParchmentCard>

              <ParchmentCard title="Сторона игроков">
                <div className="tavern-battle-roster">
                  {hero && (
                    <div className="tavern-battle-entry">
                      <div className="tavern-battle-entry-info">
                        <div className="tavern-battle-entry-head">
                          <HeroIcon size={17} />
                          <span className="tavern-battle-entry-name">{hero.name}</span>
                          {hero.cursed && (
                            <span className="tavern-table-badge-curse">
                              <CurseIcon size={15} />
                              <span>Проклят</span>
                            </span>
                          )}
                        </div>
                        <span className="tavern-battle-entry-sub">{charDetail(hero)}</span>
                      </div>
                      <span className="tavern-battle-entry-power">
                        <PowerIcon size={16} />
                        <strong>{power(hero)}</strong>
                      </span>
                    </div>
                  )}

                  {helper && (
                    <div className="tavern-battle-entry">
                      <div className="tavern-battle-entry-info">
                        <div className="tavern-battle-entry-head">
                          <HelperIcon size={16} />
                          <span className="tavern-battle-entry-name">{helper.name}</span>
                          <span className="tavern-battle-role-tag">Помощник</span>
                          {helper.cursed && (
                            <span className="tavern-table-badge-curse">
                              <CurseIcon size={13} />
                              <span>Проклят</span>
                            </span>
                          )}
                        </div>
                        <span className="tavern-battle-entry-sub">{charDetail(helper)}</span>
                      </div>
                      <div className="tavern-battle-entry-right">
                        <span className="tavern-battle-entry-power">
                          <PowerIcon size={15} />
                          <strong>{power(helper)}</strong>
                        </span>
                        {admin && (
                          <button
                            type="button"
                            className="tavern-table-step-btn"
                            aria-label="Убрать помощника"
                            onClick={() => dispatch(action.removeHelper())}
                          >
                            <CloseIcon size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {admin && !helper && (
                  <button
                    type="button"
                    className="tavern-battle-add-btn"
                    onClick={() => dispatch(action.openModal({ kind: "helper" }))}
                  >
                    <HelperIcon size={18} />
                    <span>Добавить помощника</span>
                  </button>
                )}

                {admin ? (
                  <div className="tavern-table-steppers">
                    <div className="tavern-table-mini-stepper" role="group" aria-label="Бонус игроков">
                      <span className="tavern-table-mini-label">Бонус</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Бонус"
                          disabled={b.heroBonus <= 0}
                          onClick={() => dispatch(action.battleMod("heroBonus", -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">+{b.heroBonus}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Бонус"
                          onClick={() => dispatch(action.battleMod("heroBonus", 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="tavern-table-mini-stepper" role="group" aria-label="Штраф игроков">
                      <span className="tavern-table-mini-label">Штраф</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Штраф"
                          disabled={b.heroDebuff <= 0}
                          onClick={() => dispatch(action.battleMod("heroDebuff", -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">−{b.heroDebuff}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Штраф"
                          onClick={() => dispatch(action.battleMod("heroDebuff", 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="tavern-battle-mods-readonly">
                    <span>Бонус: +{b.heroBonus}</span>
                    <span>Штраф: −{b.heroDebuff}</span>
                  </div>
                )}
              </ParchmentCard>

              <ParchmentCard title={`Сторона монстров (${b.monsters.length})`}>
                <div className="tavern-battle-roster">
                  {b.monsters.map((monster) => (
                    <div className="tavern-battle-entry" key={monster.id}>
                      <div className="tavern-battle-entry-info">
                        <div className="tavern-battle-entry-head">
                          <MonsterIcon size={17} />
                          <span className="tavern-battle-entry-name">{monster.name}</span>
                        </div>
                      </div>
                      <div className="tavern-battle-entry-right">
                        {admin ? (
                          <button
                            type="button"
                            className="tavern-battle-power-btn"
                            aria-label="Изменить силу монстра"
                            onClick={() =>
                              dispatch(action.openModal({ kind: "monster", editId: monster.id }))
                            }
                          >
                            <PowerIcon size={16} />
                            <span>{monster.power}</span>
                          </button>
                        ) : (
                          <span className="tavern-battle-entry-power">
                            <PowerIcon size={16} />
                            <strong>{monster.power}</strong>
                          </span>
                        )}
                        {admin && (
                          <button
                            type="button"
                            className="tavern-table-step-btn"
                            aria-label="Удалить монстра"
                            onClick={() => dispatch(action.removeMonster(monster.id))}
                          >
                            <CloseIcon size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {admin && (
                  <button
                    type="button"
                    className="tavern-battle-add-btn"
                    onClick={() => dispatch(action.openModal({ kind: "monster", editId: null }))}
                  >
                    <MonsterIcon size={20} />
                    <span>Добавить монстра</span>
                  </button>
                )}

                {admin ? (
                  <div className="tavern-table-steppers">
                    <div className="tavern-table-mini-stepper" role="group" aria-label="Бонус монстров">
                      <span className="tavern-table-mini-label">Бонус</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Бонус монстров"
                          disabled={b.monsterBonus <= 0}
                          onClick={() => dispatch(action.battleMod("monsterBonus", -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">+{b.monsterBonus}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Бонус монстров"
                          onClick={() => dispatch(action.battleMod("monsterBonus", 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="tavern-table-mini-stepper" role="group" aria-label="Штраф монстров">
                      <span className="tavern-table-mini-label">Штраф</span>
                      <div className="tavern-table-mini-btns">
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Уменьшить: Штраф монстров"
                          disabled={b.monsterDebuff <= 0}
                          onClick={() => dispatch(action.battleMod("monsterDebuff", -1))}
                        >
                          <MinusIcon size={16} />
                        </button>
                        <span className="tavern-table-step-val">−{b.monsterDebuff}</span>
                        <button
                          type="button"
                          className="tavern-table-step-btn"
                          aria-label="Увеличить: Штраф монстров"
                          onClick={() => dispatch(action.battleMod("monsterDebuff", 1))}
                        >
                          <PlusIcon size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="tavern-battle-mods-readonly">
                    <span>Бонус: +{b.monsterBonus}</span>
                    <span>Штраф: −{b.monsterDebuff}</span>
                  </div>
                )}
              </ParchmentCard>

              <ParchmentCard title={`Игроки за столом (${state.characters.length})`}>
                <div className="tavern-battle-table-grid" data-testid="battle-table-roster">
                  {state.characters.map((c, index) => {
                    const isHero = b.heroId === c.id;
                    const isHelper = b.helperId === c.id;
                    const isMe = c.id === me?.id;
                    // Как и в лобби, хост — первый участник комнаты; на его
                    // устройстве хостом считается собственный персонаж.
                    const isHost = index === 0 || (admin && c.profileId === state.localPlayerId);
                    const signedBonus = c.bonus >= 0 ? `+${c.bonus}` : `${c.bonus}`;
                    const cardClass = [
                      "tavern-battle-table-card",
                      isHero ? "tavern-battle-table-card--hero" : "",
                      isHelper ? "tavern-battle-table-card--helper" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");

                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={cardClass}
                        data-testid={isMe ? "own-battle-card" : "battle-table-card"}
                        data-battle-role={isHero ? "hero" : isHelper ? "helper" : "table"}
                        onClick={() => dispatch(action.openCharacter(c.id))}
                      >
                        <span className="tavern-battle-table-top">
                          <span className="tavern-battle-table-name">{c.name}</span>
                          <span className="tavern-battle-table-marks">
                            {isHost && <CrownIcon size={13} title="Хост" />}
                            {c.cursed && <CurseIcon size={13} title="Проклят" />}
                          </span>
                        </span>
                        <span className="tavern-battle-table-stats">
                          <span
                            className="tavern-power-pill tavern-power-pill--xs tavern-power-pill--level"
                            aria-label={`Уровень ${c.level}`}
                          >
                            <LevelIcon size={13} />
                            <strong>{c.level}</strong>
                          </span>
                          <span
                            className="tavern-power-pill tavern-power-pill--xs"
                            aria-label={`Сила ${personalBattlePower(c, b)}`}
                          >
                            <PowerIcon size={13} />
                            <strong>{personalBattlePower(c, b)}</strong>
                          </span>
                        </span>
                        <span className="tavern-battle-table-power-sub">
                          Бон. {signedBonus}
                        </span>
                        <span className="tavern-battle-table-traits">{charDetail(c)}</span>
                        {(isMe || isHero || isHelper) && (
                          <span className="tavern-battle-table-badges">
                            {isMe && (
                              <span className="tavern-battle-table-badge tavern-battle-table-badge--self">
                                Вы
                              </span>
                            )}
                            {isHero && (
                              <span className="tavern-battle-table-badge tavern-battle-table-badge--hero">
                                Герой
                              </span>
                            )}
                            {isHelper && (
                              <span className="tavern-battle-table-badge tavern-battle-table-badge--helper">
                                Помощник
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </ParchmentCard>

              {admin && (
                <TavernButton
                  variant="primary"
                  size="action"
                  onClick={() => dispatch(action.openModal({ kind: "result" }))}
                >
                  Завершить бой
                </TavernButton>
              )}
            </>
          )}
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
              onClick: () => dispatch(action.go(tableScreen)),
            },
            {
              id: "battle",
              label: "Бой",
              icon: <SwordsIcon size={20} />,
              active: true,
              onClick: () => {},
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
