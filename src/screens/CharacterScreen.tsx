import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  activeChar,
  canEditIdentity,
  isBattleParticipant,
  isThief,
  power,
} from "../model/state";
import { CLASSES, GENDERS, RACES, SECOND_CLASSES } from "../model/constants";
import { getCharacterEpicAbilities } from "../model/epicAbilities";
import {
  CurseIcon,
  FemaleIcon,
  LevelIcon,
  MaleIcon,
  MinusIcon,
  ParchmentCard,
  PlusIcon,
  PowerIcon,
  SwordsIcon,
  TavernButton,
  TavernSelect,
  TavernSettingRow,
  TavernShell,
  TavernSwitch,
  TavernTopBar,
} from "../components/tavern";

function formatSignedBonus(bonus: number): string {
  return bonus >= 0 ? `+${bonus}` : `${bonus}`;
}

export function CharacterScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const c = activeChar(state);
  const epicAbilities = getCharacterEpicAbilities(c, state.settings);

  const isAdmin = state.role === "admin";
  const editAllowed = canEditIdentity(state, c.id);
  const inBattle = isBattleParticipant(state, c.id);

  const backScreen = !state.partyStarted ? "lobby" : isAdmin ? "admin" : "player";

  const raceLabel = c.halfBlood ? "Раса 1" : "Раса";
  const classLabel = c.superMunchkin ? "Класс 1" : "Класс";

  return (
    <TavernShell headerVariant="compact" className="tavern-character">
      <TavernTopBar
        title={c.name}
        subtitle={`Ур. ${c.level} · Сила ${power(c)}`}
        onBack={() => dispatch(action.go(backScreen))}
      />

      <div className="tavern-character-stack">
        <ParchmentCard title="Показатели">
          <div className="tavern-character-summary">
            <div className="tavern-stat-pair">
              <div
                className="tavern-power-hero tavern-power-hero--level"
                data-testid="char-level-badge"
                aria-label={`Уровень ${c.level}`}
              >
                <div className="tavern-power-hero-val">
                  <LevelIcon size={22} className="tavern-power-icon" />
                  <span className="tavern-power-num">{c.level}</span>
                </div>
                <span className="tavern-power-label">Уровень</span>
              </div>
              <div
                className="tavern-power-hero"
                data-testid="char-power-badge"
                aria-label={`Общая сила ${power(c)}`}
              >
                <div className="tavern-power-hero-val">
                  <PowerIcon size={22} className="tavern-power-icon" />
                  <span className="tavern-power-num">{power(c)}</span>
                </div>
                <span className="tavern-power-label">Общая сила</span>
              </div>
            </div>
            <div className="tavern-character-summary-meta">
              <span className="tavern-power-sub">
                Бонус {formatSignedBonus(c.bonus)} · Цель {state.settings.winLevel} ур.
              </span>
              {c.cursed && (
                <span className="tavern-table-badge-curse">
                  <CurseIcon size={15} />
                  <span>Проклят</span>
                </span>
              )}
            </div>
          </div>

          {isAdmin && (
            <>
              <div className="tavern-table-steppers">
                <div className="tavern-table-mini-stepper" role="group" aria-label="Уровень">
                  <span className="tavern-table-mini-label">Уровень</span>
                  <div className="tavern-table-mini-btns">
                    <button
                      type="button"
                      className="tavern-table-step-btn"
                      aria-label="Уменьшить: Уровень"
                      disabled={c.level <= 1}
                      onClick={() => dispatch(action.stepLevel(c.id, -1))}
                    >
                      <MinusIcon size={16} />
                    </button>
                    <span className="tavern-table-step-val">{c.level}</span>
                    <button
                      type="button"
                      className="tavern-table-step-btn"
                      aria-label="Увеличить: Уровень"
                      onClick={() => dispatch(action.stepLevel(c.id, 1))}
                    >
                      <PlusIcon size={16} />
                    </button>
                  </div>
                </div>

                <div className="tavern-table-mini-stepper" role="group" aria-label="Бонус">
                  <span className="tavern-table-mini-label">Бонус</span>
                  <div className="tavern-table-mini-btns">
                    <button
                      type="button"
                      className="tavern-table-step-btn"
                      aria-label="Уменьшить: Бонус"
                      onClick={() => dispatch(action.stepBonus(c.id, -1))}
                    >
                      <MinusIcon size={16} />
                    </button>
                    <span className="tavern-table-step-val">{formatSignedBonus(c.bonus)}</span>
                    <button
                      type="button"
                      className="tavern-table-step-btn"
                      aria-label="Увеличить: Бонус"
                      onClick={() => dispatch(action.stepBonus(c.id, 1))}
                    >
                      <PlusIcon size={16} />
                    </button>
                  </div>
                </div>
              </div>

              <TavernSettingRow
                label="Проклятие"
                control={
                  <TavernSwitch
                    label="Проклятие"
                    checked={c.cursed}
                    onChange={() => dispatch(action.toggleCurse(c.id))}
                  />
                }
              />
            </>
          )}
        </ParchmentCard>

        {epicAbilities.length > 0 && (
          <ParchmentCard title="Эпические способности">
            <p className="tavern-epic-sub">Активно с 10 ур. · нажмите для правил</p>
            <div className="tavern-epic-list">
              {epicAbilities.map((ability) => (
                <button
                  key={ability.id}
                  type="button"
                  className="tavern-epic-item"
                  onClick={() => {
                    dispatch(action.setRulesQuery(ability.title));
                    dispatch(action.go("rules"));
                  }}
                >
                  <span className="tavern-epic-item-main">
                    <span className="tavern-epic-item-source">
                      Эпическая способность · {ability.sourceName}
                    </span>
                    <strong className="tavern-epic-item-title">{ability.title}</strong>
                  </span>
                  <span className="tavern-epic-item-link">Справочник ›</span>
                </button>
              ))}
            </div>
          </ParchmentCard>
        )}

        <ParchmentCard title="Пол, раса и класс">
          {!editAllowed && (
            <p className="tavern-character-lock" role="status">
              {inBattle
                ? "Во время вашего боя смену пола, расы и класса нужно отложить до его завершения"
                : "Изменять характеристики другого игрока может только хост"}
            </p>
          )}

          <div className="tavern-character-field-group">
            <span className="tavern-setting-label">Пол</span>
            <div className="tavern-character-gender-grid" role="group" aria-label="Пол">
              {GENDERS.filter((g) => g !== "Не выбран").map((g) => {
                const active = c.gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    className={`tavern-character-gender-btn${active ? " tavern-character-gender-btn--active" : ""}`}
                    aria-pressed={active}
                    disabled={!editAllowed}
                    onClick={() => dispatch(action.setGender(c.id, g))}
                  >
                    {g === "Мужской" && <MaleIcon size={16} />}
                    {g === "Женский" && <FemaleIcon size={16} />}
                    <span>{g}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <TavernSettingRow
            label={raceLabel}
            htmlFor="char-race-1"
            control={
              <TavernSelect
                id="char-race-1"
                className="tavern-character-select"
                value={c.race}
                disabled={!editAllowed}
                onChange={(e) => dispatch(action.setRace(c.id, e.target.value))}
              >
                {RACES.filter((r) => !c.halfBlood || r !== c.race2).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </TavernSelect>
            }
          />

          <TavernSettingRow
            label="Полукровка"
            control={
              <TavernSwitch
                label="Полукровка"
                checked={c.halfBlood}
                disabled={!editAllowed}
                onChange={() => dispatch(action.toggleHalfBlood(c.id))}
              />
            }
          />

          {c.halfBlood && (
            <TavernSettingRow
              label="Раса 2"
              htmlFor="char-race-2"
              control={
                <TavernSelect
                  id="char-race-2"
                  className="tavern-character-select"
                  value={c.race2 ?? ""}
                  disabled={!editAllowed}
                  onChange={(e) => dispatch(action.setRace2(c.id, e.target.value))}
                >
                  <option value="">Не выбран</option>
                  {RACES.filter((r) => r !== c.race).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </TavernSelect>
              }
            />
          )}

          <TavernSettingRow
            label={classLabel}
            htmlFor="char-class-1"
            control={
              <TavernSelect
                id="char-class-1"
                className="tavern-character-select"
                value={c.cls}
                disabled={!editAllowed}
                onChange={(e) => dispatch(action.setClass(c.id, e.target.value))}
              >
                {CLASSES.filter((cl) => !c.superMunchkin || !c.cls2 || cl !== c.cls2).map((cl) => (
                  <option key={cl} value={cl}>
                    {cl}
                  </option>
                ))}
              </TavernSelect>
            }
          />

          <TavernSettingRow
            label="Суперманчкин"
            control={
              <TavernSwitch
                label="Суперманчкин"
                checked={c.superMunchkin}
                disabled={!editAllowed}
                onChange={() => dispatch(action.toggleSuperMunchkin(c.id))}
              />
            }
          />

          {c.superMunchkin && (
            <TavernSettingRow
              label="Класс 2"
              htmlFor="char-class-2"
              control={
                <TavernSelect
                  id="char-class-2"
                  className="tavern-character-select"
                  value={c.cls2 ?? ""}
                  disabled={!editAllowed}
                  onChange={(e) => dispatch(action.setClass2(c.id, e.target.value))}
                >
                  <option value="">Не выбран</option>
                  {SECOND_CLASSES.filter((cl) => cl !== c.cls).map((cl) => (
                    <option key={cl} value={cl}>
                      {cl}
                    </option>
                  ))}
                </TavernSelect>
              }
            />
          )}
        </ParchmentCard>

        {isThief(c) && (isAdmin || c.profileId === state.localPlayerId) && (
          <TavernButton
            variant="parchment"
            size="action"
            fullWidth
            onClick={() => dispatch(action.openModal({ kind: "theft", charId: c.id }))}
          >
            Воровство
          </TavernButton>
        )}

        {isAdmin && state.partyStarted && !state.battle && (
          <TavernButton
            variant="primary"
            size="action"
            icon={<SwordsIcon size={20} />}
            disabled={c.dead}
            onClick={() => dispatch(action.startBattle(c.id))}
          >
            Начать бой
          </TavernButton>
        )}
      </div>
    </TavernShell>
  );
}
