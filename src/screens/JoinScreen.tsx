import { useState } from "react";
import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { Button, Card, Select } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function JoinScreen() {
  const state = useGame();
  const dispatch = useDispatch();
  const [roomCode, setRoomCode] = useState(state.roomCode);
  const [profileId, setProfileId] = useState(state.selectedProfileId);
  const [error, setError] = useState("");
  const expectedCode = state.roomCode.trim().toUpperCase();

  const useCurrentCode = () => {
    setRoomCode(state.roomCode);
    setError("");
  };

  const submit = () => {
    const entered = roomCode.trim().toUpperCase();
    if (!entered || entered !== expectedCode) {
      setError(`Код не совпадает. Текущая демо-комната: ${state.roomCode}.`);
      return;
    }
    setError("");
    dispatch(action.joinRoom(profileId, entered));
  };

  return (
    <ScreenShell>
      <TopBar title="Подключиться" onBack={() => dispatch(action.go("home"))} />
      <Card>
        <div className="stack">
          <div className="field">
            <label htmlFor="room-input">Код комнаты</label>
            <input
              id="room-input"
              value={roomCode}
              maxLength={8}
              placeholder="Введите код"
              aria-invalid={!!error}
              aria-describedby={error ? "room-error" : undefined}
              onChange={(e) => {
                setRoomCode(e.target.value.toUpperCase());
                if (error) setError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
          </div>
          {error ? (
            <div className="pill-warning" id="room-error" role="alert">
              {error}
            </div>
          ) : null}
          <Select
            label="Ваш персонаж"
            value={profileId}
            options={state.profiles.map((p) => ({ value: p.id, label: p.name }))}
            onChange={setProfileId}
          />
          <p className="muted-note">
            Демо-комната работает на одном устройстве: реальное подключение по Wi-Fi или точке доступа ещё не реализовано. Текущий код: <strong>{state.roomCode}</strong>.
          </p>
          <Button variant="secondary" onClick={useCurrentCode}>
            Подставить текущий код
          </Button>
          <Button variant="primary" onClick={submit}>
            Войти в комнату
          </Button>
        </div>
      </Card>
    </ScreenShell>
  );
}
