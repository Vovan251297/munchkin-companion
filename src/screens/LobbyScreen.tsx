import { useEffect, useRef, useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { formatTimer, power } from "../model/state";
import {
  buildLanInviteUrl,
  getDefaultLanEndpoint,
  isNativeLanHostAvailable,
  normalizeWsEndpoint,
  useSafeLan,
} from "../net";
import {
  CopyIcon,
  CrownIcon,
  LevelIcon,
  ParchmentCard,
  PowerIcon,
  TavernButton,
  TavernInput,
  TavernQrCode,
  TavernShell,
  TavernTopBar,
  TrashIcon,
} from "../components/tavern";

export function LobbyScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const lan = useSafeLan();
  const s = state.settings;
  const isAdmin = state.role === "admin";

  const [endpointInput, setEndpointInput] = useState(
    () =>
      lan.endpoint ||
      getDefaultLanEndpoint(typeof window !== "undefined" ? window.location : undefined),
  );
  const [copied, setCopied] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inviteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (inviteTimerRef.current) clearTimeout(inviteTimerRef.current);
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

  const activeEndpoint = lan.endpoint || normalizeWsEndpoint(endpointInput);
  const inviteUrl = buildLanInviteUrl({
    endpoint: activeEndpoint,
    roomCode: state.roomCode,
    origin: isNativeLanHostAvailable()
      ? undefined
      : typeof window !== "undefined"
        ? window.location.origin
        : undefined,
  });

  const handleCopyInvite = () => {
    try {
      navigator.clipboard?.writeText?.(inviteUrl)?.catch?.(() => {});
    } catch {
      // Игнорируем отказ буфера обмена в средах без разрешений
    }
    setInviteCopied(true);
    if (inviteTimerRef.current) clearTimeout(inviteTimerRef.current);
    inviteTimerRef.current = setTimeout(() => setInviteCopied(false), 2000);
  };

  const activeTimers: string[] = [];
  if (s.turnTimer) activeTimers.push(`Ход ${formatTimer(s.turnSeconds)}`);
  if (s.fightTimer) activeTimers.push(`Бой ${formatTimer(s.fightSeconds)}`);
  const timersText = activeTimers.length > 0 ? activeTimers.join(" · ") : "Таймеры выкл.";

  const hostStatusLabel =
    lan.status === "connecting"
      ? "Подключение..."
      : lan.status === "connected"
        ? `В сети · игроков: ${lan.connectedPeers}`
        : "Нет связи";

  const clientStatusLabel =
    lan.status === "connected"
      ? "Подключено к хосту"
      : lan.status === "connecting"
        ? "Переподключение..."
        : "Нет связи с хостом";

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

          {isAdmin ? (
            <div className="tavern-lan-box">
              <h3 className="tavern-lan-title">Локальная сеть (LAN)</h3>
              <div className="tavern-lan-field">
                <label htmlFor="lobby-lan-endpoint" className="tavern-setting-label">
                  Адрес сервера LAN
                </label>
                <TavernInput
                  id="lobby-lan-endpoint"
                  value={endpointInput}
                  placeholder="ws://192.168.1.42:8787"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={lan.mode === "host"}
                  onChange={(e) => setEndpointInput(e.target.value)}
                />
              </div>

              {lan.mode !== "host" ? (
                <TavernButton
                  variant="parchment"
                  size="action"
                  fullWidth
                  onClick={() => lan.startHosting(normalizeWsEndpoint(endpointInput))}
                >
                  Открыть комнату по LAN
                </TavernButton>
              ) : (
                <div className="tavern-lan-active">
                  <div className="tavern-lan-status-row">
                    <span className="tavern-lan-status" role="status">
                      <span
                        className={`tavern-lan-dot tavern-lan-dot--${lan.status}`}
                        aria-hidden="true"
                      />
                      <span>{hostStatusLabel}</span>
                    </span>
                    <button
                      type="button"
                      className="tavern-lan-disconnect-btn"
                      onClick={() => lan.disconnectLan()}
                    >
                      Отключить LAN
                    </button>
                  </div>

                  <div className="tavern-qr-wrap">
                    <TavernQrCode value={inviteUrl} size={184} label="QR-код комнаты" />
                    <p className="tavern-lan-caption">
                      Отсканируйте камерой телефона в одном Wi-Fi
                    </p>
                  </div>

                  <TavernButton
                    variant="parchment"
                    size="action"
                    fullWidth
                    icon={<CopyIcon size={18} />}
                    onClick={handleCopyInvite}
                  >
                    {inviteCopied ? "Ссылка скопирована" : "Скопировать ссылку"}
                  </TavernButton>
                </div>
              )}

              {lan.lastError && (
                <p className="tavern-field-error" role="alert">
                  {lan.lastError}
                </p>
              )}
            </div>
          ) : (
            <div className="tavern-lan-box">
              {lan.mode === "client" ? (
                <div className="tavern-lan-status-row">
                  <span className="tavern-lan-status" role="status">
                    <span
                      className={`tavern-lan-dot tavern-lan-dot--${lan.status}`}
                      aria-hidden="true"
                    />
                    <span>{clientStatusLabel}</span>
                  </span>
                  <button
                    type="button"
                    className="tavern-lan-disconnect-btn"
                    onClick={() => lan.disconnectLan()}
                  >
                    Отключиться
                  </button>
                </div>
              ) : (
                <p className="tavern-table-note">Локальный режим</p>
              )}
              {lan.lastError && (
                <p className="tavern-field-error" role="alert">
                  {lan.lastError}
                </p>
              )}
            </div>
          )}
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
                      <span className="tavern-stat-pills tavern-stat-pills--end">
                        <span
                          className="tavern-power-pill tavern-power-pill--sm tavern-power-pill--level"
                          aria-label={`Уровень ${c.level}`}
                        >
                          <LevelIcon size={14} />
                          <strong>{c.level}</strong>
                        </span>
                        <span
                          className="tavern-power-pill tavern-power-pill--sm"
                          aria-label={`Сила ${power(c)}`}
                        >
                          <PowerIcon size={14} />
                          <strong>{power(c)}</strong>
                        </span>
                      </span>
                    </span>
                    <span className="tavern-lobby-member-meta">
                      {c.race}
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
