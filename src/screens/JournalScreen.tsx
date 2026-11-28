import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { currentChar, formatTime } from "../model/state";
import {
  BookIcon,
  GearIcon,
  ParchmentCard,
  ScrollIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernButton,
  TavernDiceBar,
  TavernShell,
  TavernTopBar,
  UsersIcon,
} from "../components/tavern";

export function JournalScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const isAdmin = state.role === "admin";
  const tableScreen = isAdmin ? "admin" : "player";
  const backTarget = state.partyStarted ? tableScreen : "home";
  const eventsReversed = [...state.events].reverse();
  const targetChar = state.characters.length > 0 ? currentChar(state) : undefined;

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-journal">
        <TavernTopBar
          title="Журнал"
          subtitle={`Событий: ${state.events.length}`}
          onBack={() => dispatch(action.go(backTarget))}
        />

        <div className="tavern-journal-stack">
          <div className="tavern-journal-actions">
            <TavernButton
              variant="parchment"
              size="action"
              fullWidth={!isAdmin || !targetChar}
              onClick={() => {
                dispatch(action.setStatsTab("party"));
                dispatch(action.go("stats"));
              }}
            >
              Статистика
            </TavernButton>
            {isAdmin && targetChar && (
              <TavernButton
                variant="primary"
                size="action"
                fullWidth={false}
                onClick={() =>
                  dispatch(action.openModal({ kind: "game-event", charId: targetChar.id }))
                }
              >
                Отметить событие
              </TavernButton>
            )}
          </div>

          <ParchmentCard title="Хроника партии">
            {eventsReversed.length === 0 ? (
              <p className="tavern-table-note">В этой партии пока нет записей</p>
            ) : (
              <ul className="tavern-journal-list">
                {eventsReversed.map((e) => (
                  <li className="tavern-journal-item" key={e.id}>
                    <time className="tavern-journal-time">{formatTime(e.time)}</time>
                    <div className="tavern-journal-body">
                      <span className="tavern-journal-label">{e.label}</span>
                      {e.actor && <span className="tavern-journal-actor">{e.actor}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ParchmentCard>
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
                active: true,
                onClick: () => {},
              },
              {
                id: "rules",
                label: "Справочник",
                icon: <BookIcon size={20} />,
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
