import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { aggregateProfile, makeSessionKey } from "../model/history";
import type { ChoiceLeader, SessionHistoryEntry } from "../model/history";
import { findChar, findProfile, mostCommon, plural } from "../model/state";
import { Card, Tabs } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";
import { ProfileStatTiles, StatTiles } from "./shared";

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
    <details>
      <summary className="row" style={{ cursor: "pointer", justifyContent: "space-between" }}>
        <strong>{entry.name}</strong>
        <span className="muted">
          {formatArchivedAt(entry.archivedAt)} · комната {entry.roomCode}
        </span>
      </summary>
      <div className="stack" style={{ marginTop: 8 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">Бои</span>
          <strong>
            {entry.fights} · побед {entry.wins} · поражений {entry.losses}
          </strong>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">Макс. сила / перевес</span>
          <strong>
            {entry.maxPower} / {entry.wins > 0 ? entry.bestMargin : "—"}
          </strong>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">Ассисты / кражи / проклятия</span>
          <strong>
            {entry.assists} / {entry.stolenGood + entry.stolenBad} / {entry.cursesGot + entry.cursesThrown}
          </strong>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">Выборы в партии</span>
          <strong style={{ textAlign: "right" }}>
            {mostCommon(entry.raceChoices)} · {mostCommon(entry.classChoices)}
          </strong>
        </div>
        <div className="divider" />
        <strong>Журнал партии</strong>
        {events.length === 0 ? (
          <span className="muted">События не сохранены.</span>
        ) : (
          events.map((event) => (
            <div className="row" key={event.id} style={{ alignItems: "flex-start" }}>
              <time className="muted">
                {new Date(event.time).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
              </time>
              <span style={{ flex: 1, minWidth: 0 }}>
                {event.label}
                <span className="muted" style={{ display: "block" }}>
                  {event.actor}
                </span>
              </span>
            </div>
          ))
        )}
      </div>
    </details>
  );
}

export function StatsScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const active = findChar(state, state.activeCharacterId);
  const c = active ?? state.characters.find((ch) => ch.profileId === state.selectedProfileId) ?? null;
  const profileId = c?.profileId ?? state.selectedProfileId;
  const profile = findProfile(state, profileId);
  const allTime = state.statsTab === "all";
  const history = state.history ?? {};
  const archived = history[profileId] ?? [];
  const currentKey = c ? makeSessionKey(state.roomCode, c.id) : "";
  const currentArchived = currentKey
    ? archived.some((entry) => entry.sessionKey === currentKey)
    : false;
  const summary = aggregateProfile(
    history,
    profileId,
    c ? { character: c, roomCode: state.roomCode } : undefined,
  );
  const totalParties =
    (profile?.plays ?? 0) + (state.partyStarted && c && !currentArchived ? 1 : 0);

  return (
    <ScreenShell>
      <TopBar title="Статистика" onBack={() => dispatch(action.go(c ? "character" : "home"))} />

      <h2 className="section-title">
        {c?.name ?? profile?.name ?? "Профиль"} <span className="muted">История персонажа</span>
      </h2>

      <Tabs
        label="Период"
        value={state.statsTab}
        options={[
          { value: "party", label: "Текущая партия" },
          { value: "all", label: "За всё время" },
        ]}
        onChange={(v) => dispatch(action.setStatsTab(v as "party" | "all"))}
      />

      <Card>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">{allTime ? "Сводные показатели профиля" : "Показатели партии"}</span>
          <span className="muted">{allTime ? "Все игры" : "Обычная игра"}</span>
        </div>
        <div className="divider" />
        {allTime ? (
          <ProfileStatTiles summary={summary} />
        ) : c ? (
          <StatTiles c={c} />
        ) : (
          <p className="muted-note">Нет активного участия в текущей партии.</p>
        )}
        {allTime ? (
          <>
            <div className="divider" />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted">Всего партий</span>
              <strong>{totalParties}</strong>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted">Побед в партиях</span>
              <strong>{profile?.wins ?? 0}</strong>
            </div>
          </>
        ) : null}
      </Card>

      <h2 className="section-title">Избранные характеристики</h2>
      <Card>
        <div className="stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Любимая раса</span>
            <strong>{allTime ? favoriteLabel(summary.favorites.race) : mostCommon(c?.raceChoices ?? {})}</strong>
          </div>
          <div className="divider" />
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Любимый класс</span>
            <strong>{allTime ? favoriteLabel(summary.favorites.class) : mostCommon(c?.classChoices ?? {})}</strong>
          </div>
          <div className="divider" />
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">Комбинация</span>
            <strong>{allTime ? favoriteLabel(summary.favorites.combo) : mostCommon(c?.comboChoices ?? {})}</strong>
          </div>
        </div>
      </Card>
      <p className="muted-note">
        Лидеры определяются по количеству осознанных выборов, а не по времени использования. Начальное состояние в партии
        не засчитывается; повторный выбор без изменения конфигурации не считается.
      </p>

      {allTime ? (
        <>
          <h2 className="section-title">
            Прошлые партии <span className="muted">{archived.length}</span>
          </h2>
          <Card>
            {archived.length === 0 ? (
              <p className="muted-note">Завершённых партий пока нет.</p>
            ) : (
              <div className="stack">
                {[...archived]
                  .sort((a, b) => b.archivedAt - a.archivedAt)
                  .map((entry) => (
                    <SessionLog key={entry.sessionKey} entry={entry} />
                  ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </ScreenShell>
  );
}
