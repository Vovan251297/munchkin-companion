import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  currentChar,
  describeDelta,
  formatTimer,
  heroTotal,
  monsterTotal,
  power,
} from "../model/state";
import { Button, CharacterRow } from "../ui";
import { ScreenShell, TimerPanel, TopBar } from "../components/Shell";
import { Portrait, CursePill } from "../components/bits";
import { charDetail, KpiGrid } from "./shared";

export function PlayerScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const me = currentChar(state);

  const battleBanner = state.battle
    ? (() => {
        const h = heroTotal(state, state.battle);
        const m = monsterTotal(state.battle);
        const d = describeDelta(h, m);
        return (
          <button
            type="button"
            className="profile-row"
            style={{ width: "100%", textAlign: "left", marginBottom: 12 }}
            onClick={() => dispatch(action.go("battle"))}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong>Сейчас идёт бой</strong>
              <span className="muted" style={{ display: "block" }}>
                Игроки {h} против {m} монстров · {d.side}
              </span>
            </span>
            <span className="muted">Подробнее ›</span>
          </button>
        );
      })()
    : null;

  return (
    <ScreenShell>
      <TopBar
        title="Партия"
        right={<Button variant="ghost" onClick={() => dispatch(action.go("settings"))} aria-label="Настройки">⚙</Button>}
      />

      {battleBanner}

      {state.settings.turnTimer && !state.battle ? (
        <TimerPanel
          label="Ход"
          left={formatTimer(state.timerLeft)}
          running={state.timerRunning}
          onToggle={() => dispatch(action.toggleTimer())}
          onExtend={() => dispatch(action.extendTimer())}
          onStop={() => dispatch(action.stopTimer())}
          onReset={() => dispatch(action.resetTimer("turn"))}
          readOnly={state.role !== "admin"}
        />
      ) : null}

      <h2 className="section-title">
        Мой персонаж <span className="muted">{state.settings.epic ? "Эпик" : "Обычная"} · до {state.settings.winLevel}</span>
      </h2>
      <div className="hero-card">
        <div className="row">
          <Portrait name={me.name} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong>{me.name}</strong>
            <span className="muted" style={{ display: "block" }}>
              {charDetail(me)}
            </span>
          </span>
          <Button variant="ghost" onClick={() => dispatch(action.openCharacter(me.id))} aria-label="Открыть карточку">
            ›
          </Button>
        </div>
        <KpiGrid level={me.level} bonus={me.bonus} />
        {me.curseNext || me.curseAlways ? <CursePill text="Проклятие отмечено" /> : null}
      </div>

      <h2 className="section-title">
        Участники партии <span className="muted">{state.characters.length} игрока</span>
      </h2>
      <div className="stack">
        {state.characters.map((c) => (
          <CharacterRow
            key={c.id}
            name={c.name}
            detail={`${charDetail(c)}${c.id === state.activeTurnId ? " · ходит" : ""}`}
            power={power(c)}
            onClick={() => dispatch(action.openCharacter(c.id))}
          />
        ))}
      </div>

      <div className="grid" style={{ marginTop: 16 }}>
        <Button variant="secondary" onClick={() => dispatch(action.go("stats"))}>
          Статистика
        </Button>
        <Button variant="secondary" onClick={() => dispatch(action.go("rules"))}>
          Справочник
        </Button>
        <Button variant="secondary" onClick={() => dispatch(action.rollDice())}>
          Кубик d6
        </Button>
      </div>

      {state.role === "admin" ? (
        <div className="actions">
          <Button onClick={() => dispatch(action.go("admin"))}>Панель администратора</Button>
        </div>
      ) : null}
    </ScreenShell>
  );
}
