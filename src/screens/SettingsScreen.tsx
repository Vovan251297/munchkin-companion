import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { Button, Card, Tabs } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function SettingsScreen() {
  const state = useGame();
  const dispatch = useDispatch();

  return (
    <ScreenShell>
      <TopBar
        title="Настройки"
        onBack={() => dispatch(action.go(state.partyStarted ? "player" : "home"))}
      />

      <Card>
        <div className="stack">
          <h3 className="section-title">Интерфейс</h3>
          <div className="setting-row">
            <div>
              <span className="setting-title">Цветовая тема</span>
              <span className="muted">Таверна / пергамент</span>
            </div>
            <span className="muted">Выбрана</span>
          </div>
          <div className="setting-row">
            <div>
              <span className="setting-title">Другие темы</span>
              <span className="muted">Тёмная гильдия и Счётная доска — позже</span>
            </div>
            <span className="muted">Будущее</span>
          </div>
        </div>
      </Card>

      <Card>
        <strong>Режим просмотра</strong>
        <p className="muted-note">
          В прототипе можно переключить роль, чтобы изучить экраны игрока и хоста.
        </p>
        <Tabs
          label="Роль"
          value={state.role}
          options={[
            { value: "admin", label: "Администратор" },
            { value: "player", label: "Игрок" },
          ]}
          onChange={(v) => dispatch(action.setRole(v as "admin" | "player"))}
        />
      </Card>

      <div className="actions">
        <Button onClick={() => dispatch(action.go("journal"))}>Журнал</Button>
        <Button onClick={() => dispatch(action.go("stats"))}>Статистика</Button>
        <Button variant="ghost" onClick={() => dispatch(action.go("rules"))}>
          Справочник
        </Button>
      </div>
    </ScreenShell>
  );
}
