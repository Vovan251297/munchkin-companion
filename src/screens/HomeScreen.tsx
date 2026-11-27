import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { Button } from "../ui";
import { ScreenShell } from "../components/Shell";
import { Portrait } from "../components/bits";

export function HomeScreen() {
  const state = useGame();
  const dispatch = useDispatch();

  return (
    <ScreenShell>
      <div className="hero-card">
        <div className="hero-title">
          <h1>Munchkin Companion</h1>
          <p className="muted">Компаньон для настольной партии</p>
        </div>
      </div>

      <div className="stack">
        {state.partyStarted ? (
          <Button variant="primary" onClick={() => dispatch(action.go("player"))}>
            Продолжить партию
          </Button>
        ) : (
          <Button variant="primary" onClick={() => dispatch(action.go("create-party"))}>
            Создать партию
          </Button>
        )}
        <Button variant="secondary" onClick={() => dispatch(action.go("join"))}>
          Подключиться к демо-комнате
        </Button>
        {state.partyStarted ? (
          <Button variant="secondary" onClick={() => dispatch(action.go("create-party"))}>
            Новая партия
          </Button>
        ) : null}
      </div>

      <h2 className="section-title">
        Мои персонажи <span className="muted">{state.profiles.length}</span>
      </h2>
      <div className="stack">
        {state.profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            className={["profile-row", p.id === state.selectedProfileId ? "active" : ""].filter(Boolean).join(" ")}
            onClick={() => dispatch(action.openProfile(p.id))}
          >
            <Portrait name={p.name} />
            <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
              <strong>{p.name}</strong>
              <span className="muted" style={{ display: "block" }}>
                Постоянный профиль
              </span>
            </span>
            <span className="muted" aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>

      <div className="actions">
        <Button onClick={() => dispatch(action.go("new-character"))}>Создать персонажа</Button>
        <Button variant="ghost" onClick={() => dispatch(action.go("rules"))}>
          Справочник
        </Button>
      </div>
    </ScreenShell>
  );
}
