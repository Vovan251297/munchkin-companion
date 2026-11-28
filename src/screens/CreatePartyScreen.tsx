import { useRef, useState, type FormEvent } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  formatTimer,
  MAX_TIMER_SECONDS,
  MAX_WIN_LEVEL,
  MIN_TIMER_SECONDS,
  MIN_WIN_LEVEL,
} from "../model/state";
import {
  ParchmentCard,
  TavernButton,
  TavernInput,
  TavernSelect,
  TavernSettingRow,
  TavernShell,
  TavernStepper,
  TavernSwitch,
  TavernTopBar,
} from "../components/tavern";

export function CreatePartyScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const s = state.settings;

  const [hostName, setHostName] = useState(() => state.lastUsedName);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = hostName.trim();
    if (!trimmed) {
      setNameError("Введите имя в партии");
      nameInputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    dispatch(action.createRoom(trimmed));
  };

  return (
    <TavernShell headerVariant="compact" className="tavern-create">
      <TavernTopBar
        title="Создать партию"
        subtitle="Общий Wi-Fi или точка доступа хоста"
        onBack={() => dispatch(action.go("home"))}
      />

      <form className="tavern-create-form" noValidate onSubmit={handleSubmit}>
        <ParchmentCard title="Ваше участие">
          <div className="tavern-create-name-block">
            <label htmlFor="create-party-host-name" className="tavern-setting-label">
              Имя в партии
            </label>
            <TavernInput
              ref={nameInputRef}
              id="create-party-host-name"
              value={hostName}
              placeholder="Введите имя"
              error={nameError}
              onChange={(e) => {
                setHostName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
            />
          </div>
        </ParchmentCard>

        <ParchmentCard title="Параметры партии">
          <TavernSettingRow
            label="Тип партии"
            htmlFor="create-party-type"
            control={
              <TavernSelect
                id="create-party-type"
                className="tavern-create-control"
                value={s.epic ? "epic" : "regular"}
                onChange={(e) => dispatch(action.setEpic(e.target.value === "epic"))}
              >
                <option value="regular">Обычная</option>
                <option value="epic">Эпическая</option>
              </TavernSelect>
            }
          />
          <TavernSettingRow
            label="Победный уровень"
            control={
              <TavernStepper
                className="tavern-create-control"
                label="Победный уровень"
                value={s.winLevel}
                min={MIN_WIN_LEVEL}
                max={MAX_WIN_LEVEL}
                step={1}
                onChange={(v) => dispatch(action.setWinLevel(v))}
              />
            }
          />
        </ParchmentCard>

        <ParchmentCard title="Таймеры">
          <TavernSettingRow
            label="Таймер хода"
            control={
              <TavernSwitch
                label="Таймер хода"
                checked={s.turnTimer}
                onChange={() => dispatch(action.toggleTimerSetting("turn"))}
              />
            }
          />
          {s.turnTimer && (
            <TavernSettingRow
              label="Длительность хода"
              control={
                <TavernStepper
                  className="tavern-create-control"
                  label="Длительность хода"
                  value={s.turnSeconds}
                  displayValue={formatTimer(s.turnSeconds)}
                  min={MIN_TIMER_SECONDS}
                  max={MAX_TIMER_SECONDS}
                  step={30}
                  onChange={(v) => dispatch(action.setTimerSeconds("turn", v))}
                />
              }
            />
          )}
          <TavernSettingRow
            label="Таймер боя"
            control={
              <TavernSwitch
                label="Таймер боя"
                checked={s.fightTimer}
                onChange={() => dispatch(action.toggleTimerSetting("fight"))}
              />
            }
          />
          {s.fightTimer && (
            <TavernSettingRow
              label="Длительность боя"
              control={
                <TavernStepper
                  className="tavern-create-control"
                  label="Длительность боя"
                  value={s.fightSeconds}
                  displayValue={formatTimer(s.fightSeconds)}
                  min={MIN_TIMER_SECONDS}
                  max={MAX_TIMER_SECONDS}
                  step={30}
                  onChange={(v) => dispatch(action.setTimerSeconds("fight", v))}
                />
              }
            />
          )}
        </ParchmentCard>

        <TavernButton
          variant="primary"
          size="action"
          type="submit"
          disabled={submitting}
        >
          Создать партию
        </TavernButton>
      </form>
    </TavernShell>
  );
}
