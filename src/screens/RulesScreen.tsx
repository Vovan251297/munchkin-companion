import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { RULES } from "../model/constants";
import {
  BookIcon,
  CloseIcon,
  GearIcon,
  ParchmentCard,
  ScrollIcon,
  SearchIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernButton,
  TavernDiceBar,
  TavernInput,
  TavernShell,
  TavernTopBar,
  UsersIcon,
} from "../components/tavern";

export function RulesScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const tableScreen = state.role === "admin" ? "admin" : "player";
  const rawQuery = state.rulesQuery;
  const q = rawQuery.trim().toLowerCase();
  const results = RULES.filter((r) => (r.title + r.category + r.body).toLowerCase().includes(q));

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-rules">
        <TavernTopBar
          title="Справочник"
          subtitle={q ? `Найдено разделов: ${results.length}` : "Краткие правила и подсказки"}
          onBack={() => dispatch(action.go(state.partyStarted ? tableScreen : "home"))}
        />

        <div className="tavern-rules-stack">
          <ParchmentCard title="Поиск по справочнику">
            <div className="tavern-rules-search">
              <span className="tavern-rules-search-icon" aria-hidden="true">
                <SearchIcon size={18} />
              </span>
              <TavernInput
                id="rules-search"
                aria-label="Поиск по справочнику"
                placeholder="Расы, классы, бои..."
                className={
                  rawQuery
                    ? "tavern-rules-search-input tavern-rules-search-input--with-clear"
                    : "tavern-rules-search-input"
                }
                value={rawQuery}
                onChange={(e) => dispatch(action.setRulesQuery(e.target.value))}
              />
              {rawQuery && (
                <button
                  type="button"
                  className="tavern-rules-clear"
                  aria-label="Очистить поиск"
                  onClick={() => dispatch(action.setRulesQuery(""))}
                >
                  <CloseIcon size={18} />
                </button>
              )}
            </div>
            <p className="tavern-table-note">
              Здесь демонстрационные краткие описания. Полный справочник с проверкой редакций и прав
              на тексты карт — отдельный модуль.
            </p>
          </ParchmentCard>

          {results.length > 0 ? (
            results.map((r) => (
              <ParchmentCard key={r.title} className="tavern-rules-article">
                <div className="tavern-rules-article-head">
                  <h2 className="tavern-rules-article-title">{r.title}</h2>
                  <span className="tavern-rules-category">{r.category}</span>
                </div>
                <p className="tavern-rules-article-body">{r.body}</p>
              </ParchmentCard>
            ))
          ) : (
            <ParchmentCard title="Поиск не дал результатов">
              <p className="tavern-table-note">По запросу ничего не найдено</p>
              <TavernButton
                variant="parchment"
                size="action"
                fullWidth
                onClick={() => dispatch(action.setRulesQuery(""))}
              >
                Сбросить поиск
              </TavernButton>
            </ParchmentCard>
          )}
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
                active: true,
                onClick: () => dispatch(action.go("rules")),
              },
              {
                id: "settings",
                label: "Настройки",
                icon: <GearIcon size={20} />,
                onClick: () => dispatch(action.go("settings")),
              },
            ]}
          />
        </footer>
      )}
    </div>
  );
}
