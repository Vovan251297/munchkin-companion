import { useEffect, useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { useSafeLan } from "../net";
import { useTheme } from "../theme";
import {
  BookIcon,
  CloseIcon,
  CrownIcon,
  GearIcon,
  ParchmentCard,
  ScrollIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernButton,
  TavernDiceBar,
  TavernSettingRow,
  TavernShell,
  TavernStepper,
  TavernSwitch,
  TavernTopBar,
  TrashIcon,
  UsersIcon,
} from "../components/tavern";

export function SettingsScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const lan = useSafeLan();
  const { theme, setTheme, themes } = useTheme();
  const [confirmClear, setConfirmClear] = useState(false);
  const [partyConfirm, setPartyConfirm] = useState<"reset" | "delete" | null>(null);

  const isAdmin = state.role === "admin";
  const tableScreen = isAdmin ? "admin" : "player";
  const hasActiveParty = Boolean(state.roomCode || state.characters.length > 0);

  useEffect(() => {
    if (!partyConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPartyConfirm(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [partyConfirm]);

  const handleConfirmResetParty = () => {
    dispatch(action.resetParty());
    setPartyConfirm(null);
  };

  const handleConfirmDeleteParty = async () => {
    setPartyConfirm(null);
    if (lan.mode === "host") {
      await lan.closeRoom("party-deleted");
    } else {
      lan.disconnectLan();
    }
    dispatch(action.deleteParty());
  };

  const handleClearStorage = () => {
    try {
      window.localStorage.clear();
    } catch {
      // Игнорируем ошибку, если localStorage недоступен.
    }
    setConfirmClear(false);
    dispatch(action.toast("Локальные данные очищены"));
  };

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-settings">
        <TavernTopBar
          title="Настройки"
          subtitle={state.partyStarted ? "Текущая партия" : "Локальный режим · v0.4"}
          onBack={() => dispatch(action.go(state.partyStarted ? tableScreen : "home"))}
        />

        <div className="tavern-settings-stack">
          {state.partyStarted && (
            <ParchmentCard title="Параметры партии">
              <div className="tavern-settings-summary">
                <div className="tavern-settings-kv">
                  <span>Код комнаты</span>
                  <strong>{state.roomCode || "—"}</strong>
                </div>
                <div className="tavern-settings-kv">
                  <span>Режим</span>
                  <strong>{state.settings.epic ? "Эпическая" : "Обычная"}</strong>
                </div>
                <div className="tavern-settings-kv">
                  <span>Победный уровень</span>
                  <strong>{state.settings.winLevel}</strong>
                </div>
              </div>

              {isAdmin ? (
                <div className="tavern-settings-controls">
                  <TavernSettingRow
                    label="Эпическая партия"
                    description="Дополнительный раздел правил с 10-го уровня"
                    control={
                      <TavernSwitch
                        label="Эпическая партия"
                        checked={state.settings.epic}
                        onChange={(next) => dispatch(action.setEpic(next))}
                      />
                    }
                  />

                  <TavernSettingRow
                    label="Победный уровень"
                    description="От 2 до 30"
                    control={
                      <TavernStepper
                        label="Победный уровень"
                        value={state.settings.winLevel}
                        min={2}
                        max={30}
                        step={1}
                        onChange={(next) => dispatch(action.setWinLevel(next))}
                      />
                    }
                  />

                  <TavernSettingRow
                    label="Таймер хода"
                    description="Ручной отсчёт времени хода"
                    control={
                      <TavernSwitch
                        label="Таймер хода"
                        checked={state.settings.turnTimer}
                        onChange={() => dispatch(action.toggleTimerSetting("turn"))}
                      />
                    }
                  />

                  {state.settings.turnTimer && (
                    <TavernSettingRow
                      label="Длительность хода"
                      description="10–600 сек"
                      control={
                        <TavernStepper
                          label="Длительность хода"
                          value={state.settings.turnSeconds}
                          displayValue={`${state.settings.turnSeconds} с`}
                          min={10}
                          max={600}
                          step={30}
                          onChange={(next) => dispatch(action.setTimerSeconds("turn", next))}
                        />
                      }
                    />
                  )}

                  <TavernSettingRow
                    label="Таймер боя"
                    description="Ручной отсчёт времени боя"
                    control={
                      <TavernSwitch
                        label="Таймер боя"
                        checked={state.settings.fightTimer}
                        onChange={() => dispatch(action.toggleTimerSetting("fight"))}
                      />
                    }
                  />

                  {state.settings.fightTimer && (
                    <TavernSettingRow
                      label="Длительность боя"
                      description="10–600 сек"
                      control={
                        <TavernStepper
                          label="Длительность боя"
                          value={state.settings.fightSeconds}
                          displayValue={`${state.settings.fightSeconds} с`}
                          min={10}
                          max={600}
                          step={30}
                          onChange={(next) => dispatch(action.setTimerSeconds("fight", next))}
                        />
                      }
                    />
                  )}
                </div>
              ) : (
                <>
                  <div className="tavern-settings-summary">
                    <div className="tavern-settings-kv">
                      <span>Таймер хода</span>
                      <strong>
                        {state.settings.turnTimer ? `${state.settings.turnSeconds} с` : "Выкл."}
                      </strong>
                    </div>
                    <div className="tavern-settings-kv">
                      <span>Таймер боя</span>
                      <strong>
                        {state.settings.fightTimer ? `${state.settings.fightSeconds} с` : "Выкл."}
                      </strong>
                    </div>
                  </div>
                  <p className="tavern-table-note">
                    Настройки партии, таймеры и победный уровень изменяет хост.
                  </p>
                </>
              )}
            </ParchmentCard>
          )}

          <div className="tavern-settings-appearance">
            <ParchmentCard title="Оформление">
              <div className="tavern-theme-grid" role="group" aria-label="Выбор темы оформления">
                {themes.map((item) => {
                  const isActive = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={
                        isActive
                          ? "tavern-theme-tile tavern-theme-tile--active"
                          : "tavern-theme-tile"
                      }
                      aria-pressed={isActive}
                      onClick={() => setTheme(item.id)}
                    >
                      <div className="tavern-theme-tile-top">
                        <span className="tavern-theme-swatches" aria-hidden="true">
                          <span
                            className="tavern-theme-swatch"
                            style={{ backgroundColor: item.swatches.bg }}
                          />
                          <span
                            className="tavern-theme-swatch"
                            style={{ backgroundColor: item.swatches.surface }}
                          />
                          <span
                            className="tavern-theme-swatch"
                            style={{ backgroundColor: item.swatches.accent }}
                          />
                          <span
                            className="tavern-theme-swatch"
                            style={{ backgroundColor: item.swatches.gold }}
                          />
                        </span>
                        {isActive && (
                          <span className="tavern-theme-check" aria-hidden="true">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="tavern-theme-meta">
                        <span className="tavern-theme-name">{item.name}</span>
                        <span className="tavern-theme-sub">{item.subtitle}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </ParchmentCard>
          </div>

          {hasActiveParty && (
            <ParchmentCard title="Управление партией">
              <div className="tavern-settings-party-actions">
                {isAdmin && (
                  <div className="tavern-settings-party-item">
                    <TavernButton
                      variant="primary"
                      size="action"
                      fullWidth
                      icon={<CrownIcon size={18} />}
                      onClick={() => dispatch(action.openFinishPartyModal())}
                    >
                      Завершить партию
                    </TavernButton>
                    <p className="tavern-table-note">
                      Зафиксирует победителя, сохранит партию в историю и закроет комнату.
                    </p>
                  </div>
                )}

                {isAdmin && (
                  <div className="tavern-settings-party-item">
                    <TavernButton
                      variant="parchment"
                      size="action"
                      fullWidth
                      onClick={() => setPartyConfirm("reset")}
                    >
                      Сбросить партию
                    </TavernButton>
                    <p className="tavern-table-note">
                      Обнулит уровни, бонусы, расы/классы, проклятия, бой и журнал, но сохранит состав и комнату.
                    </p>
                  </div>
                )}

                <div className="tavern-settings-party-item">
                  <TavernButton
                    variant="parchment"
                    size="action"
                    fullWidth
                    className="tavern-btn--danger-subtle"
                    icon={<TrashIcon size={18} />}
                    onClick={() => setPartyConfirm("delete")}
                  >
                    Удалить партию
                  </TavernButton>
                  <p className="tavern-table-note">
                    Удалит текущую партию без сохранения в историю и закроет LAN-соединение.
                  </p>
                </div>
              </div>
            </ParchmentCard>
          )}

          <ParchmentCard title="Приложение и данные">
            <p className="tavern-table-note">
              Локальная сеть без интернета · 4 локальные темы
            </p>
            <div className="tavern-settings-summary">
              <div className="tavern-settings-kv">
                <span>Версия интерфейса</span>
                <strong>v0.4</strong>
              </div>
              <div className="tavern-settings-kv">
                <span>Локальный игрок</span>
                <strong>{state.lastUsedName || "Не задан"}</strong>
              </div>
            </div>

            <div className="tavern-settings-actions">
              {state.partyStarted && (
                <TavernButton
                  variant="parchment"
                  size="action"
                  fullWidth
                  onClick={() => dispatch(action.go("home"))}
                >
                  В главное меню
                </TavernButton>
              )}

              {!confirmClear ? (
                <TavernButton
                  variant="parchment"
                  size="action"
                  fullWidth
                  icon={<TrashIcon size={18} />}
                  onClick={() => setConfirmClear(true)}
                >
                  Сбросить локальные данные
                </TavernButton>
              ) : (
                <div className="tavern-settings-confirm" role="group" aria-label="Подтверждение сброса">
                  <p className="tavern-table-note">
                    Удалить сохранённые на устройстве данные и историю?
                  </p>
                  <div className="tavern-settings-confirm-row">
                    <TavernButton
                      variant="primary"
                      size="action"
                      fullWidth
                      onClick={handleClearStorage}
                    >
                      Подтвердить
                    </TavernButton>
                    <TavernButton
                      variant="parchment"
                      size="action"
                      fullWidth
                      onClick={() => setConfirmClear(false)}
                    >
                      Отмена
                    </TavernButton>
                  </div>
                </div>
              )}
            </div>
          </ParchmentCard>
        </div>
      </TavernShell>

      {state.partyStarted && (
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
                active: true,
                onClick: () => dispatch(action.go("settings")),
              },
            ]}
          />
        </footer>
      )}

      {partyConfirm && (
        <div
          className="tavern-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPartyConfirm(null);
          }}
        >
          <div
            className="tavern-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-party-confirm-title"
          >
            <ParchmentCard className="tavern-modal-card">
              <div className="tavern-modal-body">
                <div
                  className={
                    partyConfirm === "delete"
                      ? "tavern-modal-head tavern-modal-head--danger"
                      : "tavern-modal-head"
                  }
                >
                  <div className="tavern-modal-title-wrap">
                    <h2 id="settings-party-confirm-title" className="tavern-modal-title">
                      {partyConfirm === "reset" ? "Сбросить партию?" : "Удалить партию?"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="tavern-modal-close"
                    aria-label="Закрыть"
                    onClick={() => setPartyConfirm(null)}
                  >
                    <CloseIcon size={18} />
                  </button>
                </div>

                <p className="tavern-table-note">
                  {partyConfirm === "reset"
                    ? "Уровни, бонусы, расы, классы, проклятия, активный бой и журнал будут обнулены. Игроки и LAN-комната останутся."
                    : "Текущая партия будет удалена без сохранения в историю, а LAN-соединение закрыто."}
                </p>

                <div className="tavern-settings-confirm-row">
                  <TavernButton
                    variant="parchment"
                    size="action"
                    fullWidth
                    onClick={() => setPartyConfirm(null)}
                  >
                    Отмена
                  </TavernButton>
                  <TavernButton
                    variant="primary"
                    size="action"
                    fullWidth
                    onClick={
                      partyConfirm === "reset" ? handleConfirmResetParty : handleConfirmDeleteParty
                    }
                  >
                    {partyConfirm === "reset" ? "Сбросить" : "Удалить"}
                  </TavernButton>
                </div>
              </div>
            </ParchmentCard>
          </div>
        </div>
      )}
    </div>
  );
}
