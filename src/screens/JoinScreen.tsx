import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import {
  clearPendingInvite,
  getPendingInvite,
  normalizeWsEndpoint,
  parseLanInvite,
  useSafeLan,
} from "../net";
import {
  ParchmentCard,
  QrCodeIcon,
  TavernButton,
  TavernInput,
  TavernShell,
  TavernTopBar,
} from "../components/tavern";

export function JoinScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const lan = useSafeLan();

  const initialInvite = useMemo(
    () =>
      getPendingInvite() ??
      parseLanInvite(typeof window !== "undefined" ? window.location.search : ""),
    [],
  );

  useEffect(() => {
    clearPendingInvite();
  }, []);

  const [playerName, setPlayerName] = useState(() => state.lastUsedName);
  const [roomCode, setRoomCode] = useState(() => initialInvite?.roomCode ?? "");
  const [endpoint, setEndpoint] = useState(() => initialInvite?.endpoint ?? "");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [codeError, setCodeError] = useState<string | undefined>(undefined);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const isConnecting = lan.mode === "client" && lan.status === "connecting";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const normalizedCode = roomCode.trim().toUpperCase();
    const trimmedEndpoint = endpoint.trim();

    const nextNameError = !trimmedName ? "Введите имя в партии" : undefined;
    const nextCodeError = !normalizedCode ? "Введите код комнаты" : undefined;

    setNameError(nextNameError);
    setCodeError(nextCodeError);

    if (nextNameError) {
      nameInputRef.current?.focus();
      return;
    }
    if (nextCodeError) {
      codeInputRef.current?.focus();
      return;
    }

    if (!trimmedEndpoint) {
      dispatch(action.joinRoom(state.localPlayerId, normalizedCode, trimmedName));
      return;
    }

    lan.connectToHost({
      endpoint: normalizeWsEndpoint(trimmedEndpoint),
      roomCode: normalizedCode,
      playerName: trimmedName,
    });
  };

  return (
    <TavernShell headerVariant="compact" className="tavern-join">
      <TavernTopBar
        title="Подключиться"
        subtitle="Общий Wi-Fi или точка доступа хоста"
        onBack={() => dispatch(action.go("home"))}
      />

      <form className="tavern-join-form" noValidate onSubmit={handleSubmit}>
        <ParchmentCard title="Ваше участие">
          <div className="tavern-join-field-block">
            <label htmlFor="join-player-name" className="tavern-setting-label">
              Имя в партии
            </label>
            <TavernInput
              ref={nameInputRef}
              id="join-player-name"
              value={playerName}
              placeholder="Введите имя"
              error={nameError}
              onChange={(e) => {
                setPlayerName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
            />
          </div>
        </ParchmentCard>

        <ParchmentCard title="Комната в локальной сети">
          <div className="tavern-join-field-block">
            <label htmlFor="join-room-code" className="tavern-setting-label">
              Код комнаты
            </label>
            <TavernInput
              ref={codeInputRef}
              id="join-room-code"
              className="tavern-join-code-input"
              value={roomCode}
              placeholder="Например, 7F3K9"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              error={codeError}
              onChange={(e) => {
                setRoomCode(e.target.value.toUpperCase());
                if (codeError) setCodeError(undefined);
              }}
            />
          </div>

          <div className="tavern-join-field-block tavern-lan-join-field">
            <label htmlFor="join-lan-endpoint" className="tavern-setting-label">
              Адрес хоста (необязательно для офлайн)
            </label>
            <TavernInput
              id="join-lan-endpoint"
              value={endpoint}
              placeholder="Например, ws://192.168.1.42:8787"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => setEndpoint(e.target.value)}
            />
          </div>

          <div className="tavern-join-hint">
            <QrCodeIcon size={18} className="tavern-join-hint-icon" />
            <span>
              Оставьте адрес пустым для локальной проверки на одном устройстве или введите адрес
              хоста из лобби / отсканируйте QR-код.
            </span>
          </div>

          {lan.lastError && (
            <p className="tavern-field-error" role="alert">
              {lan.lastError}
            </p>
          )}
        </ParchmentCard>

        <TavernButton variant="primary" size="action" type="submit" disabled={isConnecting}>
          {isConnecting ? "Подключение..." : "Подключиться"}
        </TavernButton>
      </form>
    </TavernShell>
  );
}
