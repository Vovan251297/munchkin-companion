import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { Button, Card, CharacterRow } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";
import { power } from "../model/state";

export function LobbyScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const s = state.settings;
  const isAdmin = state.role === "admin";

  return (
    <ScreenShell>
      <TopBar
        title="Лобби партии"
        onBack={() => dispatch(action.go("home"))}
        right={
          <Button variant="ghost" onClick={() => dispatch(action.go("settings"))} aria-label="Настройки">
            ⚙
          </Button>
        }
      />
      <div className="panel-hero">
        <span className="muted">Вечерний Манчкин</span>
      </div>

      <Card>
        <div className="stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div>
              <div className="muted">Код комнаты</div>
              <strong style={{ fontSize: 24, letterSpacing: 2 }}>{state.roomCode}</strong>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(state.roomCode).catch(() => {});
                }
                dispatch(action.toast(`Код комнаты: ${state.roomCode}`));
              }}
            >
              Копировать
            </Button>
          </div>
          <div className="divider" />
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Режим игры</span>
            <strong>{s.epic ? "Эпик" : "Обычная"}</strong>
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Победный уровень</span>
            <strong>{s.winLevel}</strong>
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Подключение</span>
            <strong>Локальная сеть</strong>
          </div>
        </div>
      </Card>

      <h2 className="section-title">
        Участники <span className="muted">{state.characters.length}/6</span>
      </h2>
      <div className="stack">
        {state.characters.map((c, i) => (
          <CharacterRow
            key={c.id}
            name={c.name}
            detail={i === 0 ? "Хост партии" : "Участник"}
            power={power(c)}
          />
        ))}
      </div>

      <div className="actions">
        {isAdmin ? (
          <>
            <Button variant="secondary" onClick={() => dispatch(action.openModal({ kind: "new-participant" }))}>
              Пригласить игрока
            </Button>
            {state.partyStarted ? (
              <Button variant="primary" onClick={() => dispatch(action.go("admin"))}>
                Продолжить партию
              </Button>
            ) : (
              <Button variant="primary" onClick={() => dispatch(action.startParty())}>
                Начать игру
              </Button>
            )}
          </>
        ) : state.partyStarted ? (
          <Button variant="primary" onClick={() => dispatch(action.go("player"))}>
            Перейти к партии
          </Button>
        ) : (
          <p className="muted-note" role="status">
            Ожидаем, пока администратор начнёт партию. Запуск и добавление игроков доступны только хосту.
          </p>
        )}
      </div>
    </ScreenShell>
  );
}
