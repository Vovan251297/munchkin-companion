import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { formatTime } from "../model/state";
import { Card } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function JournalScreen() {
  const state = useGame();
  const dispatch = useDispatch();

  const back = state.battle ? "battle" : "player";

  return (
    <ScreenShell>
      <TopBar title="Журнал событий" onBack={() => dispatch(action.go(back))} />
      <Card>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <strong>История партии</strong>
          <span className="muted">{state.events.length} событий</span>
        </div>
        <div className="divider" />
        {[...state.events].reverse().map((e) => (
          <div className="log-row" key={e.id}>
            <time>{formatTime(e.time)}</time>
            <div className="log-text">
              {e.label}
              <span className="muted">{e.actor}</span>
            </div>
          </div>
        ))}
      </Card>
    </ScreenShell>
  );
}
