import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { Button, Card, Tabs, Toggle } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function CreatePartyScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const s = state.settings;

  const winLevelOptions = [
    { value: "10", label: "10" },
    { value: "20", label: "20" },
    { value: "custom", label: "Свой" },
  ];
  const winLevelValue = [10, 20].includes(s.winLevel) ? String(s.winLevel) : "custom";

  return (
    <ScreenShell>
      <TopBar title="Создание партии" onBack={() => dispatch(action.go("home"))} />

      <Card>
        <div className="stack">
          <h3 className="section-title">Локальная сеть</h3>
          <p className="muted-note">
            Все участники должны быть в одной сети: общий Wi-Fi или точка доступа на телефоне хоста.
            Сейчас это локальное демо — реальное подключение устройств ещё не реализовано.
          </p>
        </div>
      </Card>

      <Card>
        <div className="stack">
          <Tabs
            label="Тип партии"
            value={s.epic ? "epic" : "normal"}
            options={[
              { value: "normal", label: "Обычная" },
              { value: "epic", label: "Эпик" },
            ]}
            onChange={(v) => dispatch(action.setEpic(v === "epic"))}
          />
          <Tabs
            label="Победный уровень"
            value={winLevelValue}
            options={winLevelOptions}
            onChange={(v) => dispatch(action.setWinLevel(v === "custom" ? 15 : Number(v)))}
          />
          {winLevelValue === "custom" && (
            <div className="field">
              <label htmlFor="custom-level">Ваш уровень</label>
              <input
                id="custom-level"
                type="number"
                min={2}
                max={100}
                value={s.winLevel}
                onChange={(e) => dispatch(action.setWinLevel(Number(e.target.value)))}
              />
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="stack">
          <h3 className="section-title">Таймеры</h3>
          <Toggle
            label="Таймер хода"
            checked={s.turnTimer}
            onChange={() => dispatch(action.toggleTimerSetting("turn"))}
          />
          {s.turnTimer && (
            <div className="field">
              <label htmlFor="turn-seconds">Длительность хода (сек)</label>
              <input
                id="turn-seconds"
                type="number"
                min={10}
                max={3600}
                value={s.turnSeconds}
                onChange={(e) => dispatch(action.setTimerSeconds("turn", Number(e.target.value)))}
              />
            </div>
          )}
          <Toggle
            label="Таймер боя"
            checked={s.fightTimer}
            onChange={() => dispatch(action.toggleTimerSetting("fight"))}
          />
          {s.fightTimer && (
            <div className="field">
              <label htmlFor="fight-seconds">Длительность боя (сек)</label>
              <input
                id="fight-seconds"
                type="number"
                min={10}
                max={3600}
                value={s.fightSeconds}
                onChange={(e) => dispatch(action.setTimerSeconds("fight", Number(e.target.value)))}
              />
            </div>
          )}
        </div>
      </Card>

      <div className="actions">
        <Button variant="primary" onClick={() => dispatch(action.createRoom())}>
          Создать партию
        </Button>
      </div>
    </ScreenShell>
  );
}
