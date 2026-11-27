import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { RULES } from "../model/constants";
import { Card } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function RulesScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const q = state.rulesQuery.toLowerCase();
  const results = RULES.filter((r) => (r.title + r.category + r.body).toLowerCase().includes(q));

  return (
    <ScreenShell>
      <TopBar title="Справочник" onBack={() => dispatch(action.go("home"))} />
      <div className="field" style={{ marginTop: 8 }}>
        <label htmlFor="rules-search">Поиск по справочнику</label>
        <input
          id="rules-search"
          placeholder="Расы, классы, бои..."
          value={state.rulesQuery}
          onChange={(e) => dispatch(action.setRulesQuery(e.target.value))}
        />
      </div>
      <p className="muted-note">
        Здесь демонстрационные краткие описания. Полный справочник с проверкой редакций и прав на тексты карт — отдельный
        модуль.
      </p>
      <div className="stack">
        {results.length ? (
          results.map((r) => (
            <Card key={r.title}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{r.title}</strong>
                <span className="muted">{r.category}</span>
              </div>
              <p className="muted-note" style={{ marginBottom: 0 }}>
                {r.body}
              </p>
            </Card>
          ))
        ) : (
          <Card>Ничего не найдено.</Card>
        )}
      </div>
    </ScreenShell>
  );
}
