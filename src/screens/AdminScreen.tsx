import { useRef } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { findChar, formatTimer } from "../model/state";
import { Button, Stepper } from "../ui";
import { ScreenShell, TopBar, TimerPanel } from "../components/Shell";
import { Portrait } from "../components/bits";
import { charDetail, KpiGrid } from "./shared";

export function AdminScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const touchX = useRef<number | null>(null);

  const index = Math.max(0, Math.min(state.adminIndex, state.characters.length - 1));
  const c = state.characters[index];
  if (!c) {
    return (
      <ScreenShell>
        <TopBar title="Администратор" onBack={() => dispatch(action.go("player"))} />
        <p className="muted-note">Нет персонажей в партии.</p>
      </ScreenShell>
    );
  }

  const onSwipeEnd = (x: number) => {
    if (touchX.current === null) return;
    const delta = x - touchX.current;
    touchX.current = null;
    if (Math.abs(delta) > 55) dispatch(delta < 0 ? action.nextAdmin() : action.prevAdmin());
  };

  return (
    <ScreenShell>
      <TopBar
        title="Администратор"
        onBack={() => dispatch(action.go("player"))}
        right={
          <Button variant="ghost" onClick={() => dispatch(action.go("settings"))} aria-label="Настройки">
            ⚙
          </Button>
        }
      />

      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted">Ходит: {findChar(state, state.activeTurnId)?.name ?? "—"}</span>
        <Button variant="secondary" onClick={() => dispatch(action.nextTurn())}>
          Передать ход
        </Button>
      </div>

      {state.settings.turnTimer ? (
        <div style={{ marginTop: 12 }}>
          <TimerPanel
            label="Ход"
            left={formatTimer(state.timerLeft)}
            running={state.timerRunning}
            onToggle={() => dispatch(action.toggleTimer())}
            onExtend={() => dispatch(action.extendTimer())}
            onStop={() => dispatch(action.stopTimer())}
            onReset={() => dispatch(action.resetTimer("turn"))}
          />
        </div>
      ) : null}

      <h2 className="section-title">
        Персонажи <span className="muted">{index + 1} из {state.characters.length}</span>
      </h2>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 9 }}>
        <Button variant="ghost" onClick={() => dispatch(action.prevAdmin())} aria-label="Предыдущий персонаж">
          ←
        </Button>
        <span className="muted">Свайп влево / вправо</span>
        <Button variant="ghost" onClick={() => dispatch(action.nextAdmin())} aria-label="Следующий персонаж">
          →
        </Button>
      </div>

      <div
        className="hero-card"
        onTouchStart={(e) => {
          touchX.current = e.changedTouches[0]?.screenX ?? null;
        }}
        onTouchEnd={(e) => onSwipeEnd(e.changedTouches[0]?.screenX ?? 0)}
      >
        <div className="row">
          <Portrait name={c.name} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong>{c.name}</strong>
            <span className="muted" style={{ display: "block" }}>
              {charDetail(c)}
            </span>
          </span>
          <Button variant="ghost" onClick={() => dispatch(action.openCharacter(c.id))} aria-label="Открыть карточку">
            ✎
          </Button>
        </div>
        <KpiGrid level={c.level} bonus={c.bonus} />

        <div className="divider" />
        <div className="stack">
          <Stepper label="Уровень" value={c.level} min={1} onChange={(v) => dispatch(action.setLevel(c.id, v))} />
          <div className="field">
            <label htmlFor={`admin-level-${c.id}`}>Точный уровень</label>
            <input
              id={`admin-level-${c.id}`}
              type="number"
              min={1}
              value={c.level}
              onChange={(e) => dispatch(action.setLevel(c.id, Number(e.target.value)))}
            />
          </div>
          <Stepper label="Бонус" value={c.bonus} onChange={(v) => dispatch(action.setBonus(c.id, v))} />
          <div className="field">
            <label htmlFor={`admin-bonus-${c.id}`}>Точный бонус</label>
            <input
              id={`admin-bonus-${c.id}`}
              type="number"
              value={c.bonus}
              onChange={(e) => dispatch(action.setBonus(c.id, Number(e.target.value)))}
            />
          </div>

          {c.curseNext || c.curseAlways ? <span className="pill-warning">Есть проклятие</span> : null}
          {state.battle ? <span className="muted-note">На комнату уже есть активный бой.</span> : null}
          <Button
            variant="primary"
            disabled={c.dead || !!state.battle}
            onClick={() => dispatch(action.startBattle(c.id))}
          >
            Начать бой
          </Button>
        </div>
      </div>

      <h2 className="section-title">Управление</h2>
      <div className="grid">
        <Button variant="secondary" onClick={() => dispatch(action.markDead(c.id))}>
          {c.dead ? "Воскресить" : "Убить"}
        </Button>
        <Button variant="secondary" onClick={() => dispatch(action.openModal({ kind: "action", action: "reset", charId: c.id }))}>
          Сбросить
        </Button>
        <Button variant="secondary" onClick={() => dispatch(action.go("journal"))}>
          История
        </Button>
        <Button variant="danger" onClick={() => dispatch(action.openModal({ kind: "action", action: "delete", charId: c.id }))}>
          Удалить
        </Button>
      </div>

      <div className="actions">
        <Button onClick={() => dispatch(action.openModal({ kind: "new-participant" }))}>Добавить персонажа</Button>
        <Button onClick={() => dispatch(action.openModal({ kind: "game-event", charId: c.id }))}>Отметить событие</Button>
        <Button onClick={() => dispatch(action.go("stats"))}>Статистика партии</Button>
        <Button variant="ghost" onClick={() => dispatch(action.go("player"))}>
          Экран игрока
        </Button>
      </div>
    </ScreenShell>
  );
}
