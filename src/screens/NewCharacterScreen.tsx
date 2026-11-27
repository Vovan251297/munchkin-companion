import { useState } from "react";
import { useDispatch } from "../store/store";
import { action } from "../model/reducer";
import { Button, Card } from "../ui";
import { ScreenShell, TopBar } from "../components/Shell";

export function NewCharacterScreen() {
  const dispatch = useDispatch();
  const [name, setName] = useState("");

  const submit = () => {
    dispatch(action.createProfile(name));
  };

  return (
    <ScreenShell>
      <TopBar title="Новый персонаж" onBack={() => dispatch(action.go("home"))} />
      <Card>
        <div className="stack">
          <div className="field">
            <label htmlFor="new-name">Имя персонажа</label>
            <input
              id="new-name"
              name="new-name"
              value={name}
              maxLength={30}
              placeholder="Например, Гимли"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
          </div>
          <p className="muted-note">
            Каждую новую партию персонаж начинает человеком 1-го уровня, без класса и бонусов. История прошлых игр
            сохраняется отдельно.
          </p>
          <Button variant="primary" onClick={submit}>
            Создать персонажа
          </Button>
        </div>
      </Card>
    </ScreenShell>
  );
}
