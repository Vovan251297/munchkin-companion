import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { aggregateProfile, makeSessionKey } from "../model/history";
import type { ChoiceLeader, SessionHistoryEntry } from "../model/history";
import { findChar, findProfile, mostCommon, plural } from "../model/state";
import {
  BookIcon,
  GearIcon,
  ParchmentCard,
  ScrollIcon,
  SwordsIcon,
  TavernBottomNav,
  TavernDiceBar,
  TavernShell,
  TavernTopBar,
  UsersIcon,
} from "../components/tavern";

function formatArchivedAt(timestamp: number): string {
  return new Date(timestamp).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function favoriteLabel(leader: ChoiceLeader | null): string {
  if (!leader) return "Не выбрано";
  return `${leader.values.join(", ")} · ${leader.count} ${plural(leader.count, "выбор", "выбора", "выборов")}`;
}

function SessionLog({ entry }: { entry: SessionHistoryEntry }) {
  const events = entry.events ?? [];
  return (
    <details className="tavern-stats-session">
      <summary className="tavern-stats-session-summary">
        <strong className="tavern-stats-session-name">{entry.name}</strong>
        <span className="tavern-stats-session-meta">
          {formatArchivedAt(entry.archivedAt)} · {entry.roomCode}
        </span>
      </summary>
      <div className="tavern-stats-session-body">
        <div className="tavern-stats-kv">
          <span>Бои</span>
          <strong>
            {entry.fights} · побед {entry.wins} · поражений {entry.losses}
          </strong>
        </div>
        <div className="tavern-stats-kv">
          <span>Макс. сила / перевес</span>
          <strong>
            {entry.maxPower} / {entry.wins > 0 ? entry.bestMargin : "—"}
          </strong>
        </div>
        <div className="tavern-stats-kv">
          <span>Ассисты / кражи / проклятия</span>
          <strong>
            {entry.assists} / {entry.stolenGood + entry.stolenBad} /{" "}
            {entry.cursesGot + entry.cursesThrown}
          </strong>
        </div>
        <div className="tavern-stats-kv">
          <span>Выборы</span>
          <strong>
            {mostCommon(entry.raceChoices)} · {mostCommon(entry.classChoices)}
          </strong>
        </div>
        {events.length > 0 && (
          <ul className="tavern-stats-session-events">
            {events.map((event) => (
              <li key={event.id} className="tavern-stats-session-event">
                <time className="tavern-journal-time">
                  {new Date(event.time).toLocaleTimeString("ru-RU", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <span className="tavern-stats-session-event-text">
                  {event.label}
                  {event.actor ? ` (${event.actor})` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

export function StatsScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const isAdmin = state.role === "admin";
  const tableScreen = isAdmin ? "admin" : "player";

  const myChar =
    state.characters.find((ch) => ch.profileId === state.localPlayerId) ??
    findChar(state, state.activeCharacterId) ??
    null;
  const localPlayerId = (state.localPlayerId ?? "").trim();
  const fallbackProfileId = (state.selectedProfileId ?? "").trim();
  // После удаления партии персонажей нет, но локальная личность и история
  // остаются: «За всё время» ищем архив по localPlayerId, а не по пустому слоту.
  const profileId = myChar?.profileId || localPlayerId || fallbackProfileId;
  const profile = findProfile(state, profileId);

  const allTime = state.statsTab === "all";
  const history = state.history ?? {};
  const archived = history[profileId] ?? [];
  const archivedWins = archived.filter((entry) => entry.winner === true).length;
  const currentKey = myChar ? makeSessionKey(state.roomCode, myChar.id) : "";
  const currentArchived = currentKey
    ? archived.some((entry) => entry.sessionKey === currentKey)
    : false;

  const summary = aggregateProfile(
    history,
    profileId,
    myChar ? { character: myChar, roomCode: state.roomCode } : undefined,
  );
  const totalParties =
    Math.max(profile?.plays ?? 0, archived.length) +
    (state.partyStarted && myChar && !currentArchived ? 1 : 0);
  const totalPartyWins = Math.max(profile?.wins ?? 0, archivedWins);

  const playerTitle = myChar?.name ?? (state.lastUsedName || profile?.name || "Игрок");

  const metrics: Array<[string, number | string]> = allTime
    ? [
        ["Всего боёв", summary.fights],
        ["Побед в боях", summary.wins],
        ["Поражений", summary.losses],
        ["Смывок", summary.escapes],
        ["Ассистов", summary.assists],
        ["Макс. сила", summary.maxPower],
        ["Макс. перевес", summary.bestMargin ?? "—"],
        ["Удачных краж", summary.stolenGood],
        ["Неудачных краж", summary.stolenBad],
        ["Получено проклятий", summary.cursesGot],
        ["Брошено проклятий", summary.cursesThrown],
        ["Всего партий", totalParties],
        ["Побед в партиях", totalPartyWins],
      ]
    : myChar
      ? [
          ["Всего боёв", myChar.fights],
          ["Побед в боях", myChar.wins],
          ["Поражений", myChar.losses],
          ["Смывок", myChar.escapes],
          ["Ассистов", myChar.assists],
          ["Макс. сила", myChar.maxPower],
          ["Макс. перевес", myChar.bestMargin],
          ["Удачных краж", myChar.stolenGood],
          ["Неудачных краж", myChar.stolenBad],
          ["Получено проклятий", myChar.cursesGot],
          ["Брошено проклятий", myChar.cursesThrown],
        ]
      : [];

  return (
    <div className="tavern-table-layout">
      <TavernShell headerVariant="compact" className="tavern-stats">
        <TavernTopBar
          title={allTime ? "История партий" : "Статистика"}
          subtitle={`${playerTitle} · ${allTime ? "За всё время" : "Текущая партия"}`}
          onBack={() => dispatch(action.go(state.partyStarted ? "journal" : "home"))}
        />

        <div className="tavern-stats-stack">
          <div className="tavern-stats-tabs" role="tablist" aria-label="Период">
            <button
              type="button"
              role="tab"
              aria-selected={!allTime}
              className={`tavern-stats-tab${!allTime ? " tavern-stats-tab--active" : ""}`}
              onClick={() => dispatch(action.setStatsTab("party"))}
            >
              Текущая партия
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={allTime}
              className={`tavern-stats-tab${allTime ? " tavern-stats-tab--active" : ""}`}
              onClick={() => dispatch(action.setStatsTab("all"))}
            >
              За всё время
            </button>
          </div>

          <ParchmentCard title="Показатели">
            {!allTime && (!state.partyStarted || !myChar) ? (
              <p className="tavern-table-note">Активная партия ещё не начата</p>
            ) : (
              <div className="tavern-stats-grid">
                {metrics.map(([label, value]) => (
                  <div className="tavern-stats-tile" key={label}>
                    <span className="tavern-stats-tile-label">{label}</span>
                    <strong className="tavern-stats-tile-val">{value}</strong>
                  </div>
                ))}
              </div>
            )}
          </ParchmentCard>

          <ParchmentCard title="Избранные характеристики">
            <div className="tavern-stats-favs">
              <div className="tavern-stats-kv">
                <span>Любимая раса</span>
                <strong>
                  {allTime
                    ? favoriteLabel(summary.favorites.race)
                    : mostCommon(myChar?.raceChoices ?? {})}
                </strong>
              </div>
              <div className="tavern-stats-kv">
                <span>Любимый класс</span>
                <strong>
                  {allTime
                    ? favoriteLabel(summary.favorites.class)
                    : mostCommon(myChar?.classChoices ?? {})}
                </strong>
              </div>
              <div className="tavern-stats-kv">
                <span>Комбинация</span>
                <strong>
                  {allTime
                    ? favoriteLabel(summary.favorites.combo)
                    : mostCommon(myChar?.comboChoices ?? {})}
                </strong>
              </div>
            </div>
            <p className="tavern-table-note">
              Лидеры определяются по количеству осознанных выборов, без учёта стартового состояния
              в партии.
            </p>
          </ParchmentCard>

          {allTime && (
            <ParchmentCard title={`Прошлые партии (${archived.length})`}>
              {archived.length === 0 ? (
                <p className="tavern-table-note">Завершённых партий пока нет</p>
              ) : (
                <div className="tavern-stats-sessions">
                  {[...archived]
                    .sort((a, b) => b.archivedAt - a.archivedAt)
                    .map((entry) => (
                      <SessionLog key={entry.sessionKey} entry={entry} />
                    ))}
                </div>
              )}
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
