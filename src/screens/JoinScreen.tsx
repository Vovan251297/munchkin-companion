import { useRef, useState, type FormEvent } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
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

  const [playerName, setPlayerName] = useState(() => state.lastUsedName);
  const [roomCode, setRoomCode] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [codeError, setCodeError] = useState<string | undefined>(undefined);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const normalizedCode = roomCode.trim().toUpperCase();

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

    dispatch(action.joinRoom(state.localPlayerId, normalizedCode, trimmedName));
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
          <div className="tavern-join-hint">
            <QrCodeIcon size={18} className="tavern-join-hint-icon" />
            <span>
              Узнайте код у хоста партии. Вход по QR-коду появится в сетевом модуле LAN.
            </span>
          </div>
        </ParchmentCard>

        <TavernButton variant="primary" size="action" type="submit">
          Подключиться
        </TavernButton>
      </form>
    </TavernShell>
  );
}
