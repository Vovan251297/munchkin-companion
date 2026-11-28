import { useEffect, useRef, useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { formatTimer } from "../model/state";
import {
  CopyIcon,
  CrownIcon,
  ParchmentCard,
  QrCodeIcon,
  TavernButton,
  TavernShell,
  TavernTopBar,
  TrashIcon,
} from "../components/tavern";

export function LobbyScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const s = state.settings;
  const isAdmin = state.role === "admin";

  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyCode = () => {
    try {
      navigator.clipboard?.writeText?.(state.roomCode)?.catch?.(() => {});
    } catch {
      // Игнорируем отказ буфера обмена в средах без разрешений
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const activeTimers: string[] = [];
  if (s.turnTimer) activeTimers.push(`Ход ${formatTimer(s.turnSeconds)}`);
  if (s.fightTimer) activeTimers.push(`Бой ${formatTimer(s.fightSeconds)}`);
  const timersText = activeTimers.length > 0 ? activeTimers.join(" · ") : "Таймеры выкл.";

  return (
    <TavernShell headerVariant="compact" className="tavern-lobby">
      <TavernTopBar
        title="Лобби партии"
        subtitle="Общий Wi-Fi или точка доступа хоста"
        onBack={() => dispatch(action.go("home"))}
      />

      <div className="tavern-lobby-stack">
        <ParchmentCard title="Комната">
          <div className="tavern-lobby-code-row">
            <div className="tavern-lobby-code-wrap">
              <span className="tavern-lobby-code-label">Код комнаты</span>
              <strong className="tavern-lobby-code">{state.roomCode}</strong>
            </div>
            <div className="tavern-lobby-copy-wrap">
              {copied && (
                <span className="tavern-lobby-copied" role="status">
                  Скопировано
                </span>
              )}
              <button
                type="button"
                className="tavern-lobby-copy-btn"
                aria-label="Скопировать код комнаты"
                onClick={handleCopyCode}
              >
                <CopyIcon size={20} />
              </button>
            </div>
          </div>

          <div className="tavern-lobby-params">
            <span className="tavern-lobby-net-pill">Локальная сеть</span>
            <span>
              {s.epic ? "Эпическая" : "Обычная"} · до {s.winLevel} ур. · {timersText}
            </span>
          </div>

          <div className="tavern-lobby-hint">
            <QrCodeIcon size={18} className="tavern-lobby-hint-icon" />
            <span>
              Передайте код игрокам в одной сети. QR-код для быстрого входа появится в сетевом
              модуле LAN.
            </span>
          </div>
        </ParchmentCard>

        <ParchmentCard title={`Участники (${state.characters.length})`}>
          <ul className="tavern-lobby-list">
            {state.characters.map((c, idx) => {
              const isHost = idx === 0 || (isAdmin && c.profileId === state.localPlayerId);
              const isSelf = c.profileId === state.localPlayerId;
              const canOpen = isAdmin || isSelf;
              const canRemove = isAdmin && !isHost && state.characters.length > 1;
              const genderPart =
                c.gender && c.gender !== "Не выбран" ? ` · ${c.gender}` : "";

              return (
                <li key={c.id} className="tavern-lobby-member">
                  <button
                    type="button"
                    className="tavern-lobby-member-btn"
                    disabled={!canOpen}
                    onClick={() => canOpen && dispatch(action.openCharacter(c.id))}
                  >
                    <span className="tavern-lobby-member-top">
                      <span className="tavern-lobby-member-name">{c.name}</span>
                      {isHost && (
                        <span className="tavern-lobby-badge tavern-lobby-badge--host">
                          <CrownIcon size={14} />
                          <span>Хост</span>
                        </span>
                      )}
                      {isSelf && (
                        <span className="tavern-lobby-badge tavern-lobby-badge--self">Вы</span>
                      )}
                    </span>
                    <span className="tavern-lobby-member-meta">
                      Ур. {c.level} · {c.race}
                      {genderPart}
                    </span>
                  </button>
                  {canRemove && (
                    <button
                      type="button"
                      className="tavern-lobby-remove-btn"
                      aria-label={`Удалить участника ${c.name}`}
                      onClick={() => dispatch(action.deleteCharacter(c.id))}
                    >
                      <TrashIcon size={18} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {isAdmin && (
            <button
              type="button"
              className="tavern-lobby-add-btn"
              onClick={() => dispatch(action.openModal({ kind: "new-participant" }))}
            >
              + Добавить участника
            </button>
          )}
        </ParchmentCard>

        {isAdmin ? (
          state.partyStarted ? (
            <TavernButton
              variant="primary"
              size="action"
              onClick={() => dispatch(action.go("admin"))}
            >
              Продолжить партию
            </TavernButton>
          ) : (
            <TavernButton
              variant="primary"
              size="action"
              disabled={state.characters.length === 0}
              onClick={() => dispatch(action.startParty())}
            >
              Начать партию
            </TavernButton>
          )
        ) : state.partyStarted ? (
          <TavernButton
            variant="primary"
            size="action"
            onClick={() => dispatch(action.go("player"))}
          >
            Перейти в партию
          </TavernButton>
        ) : (
          <ParchmentCard className="tavern-lobby-wait-card">
            <p className="tavern-lobby-wait-text" role="status">
              Ожидаем, пока хост начнёт партию
            </p>
          </ParchmentCard>
        )}
      </div>
    </TavernShell>
  );
}
