import { useEffect } from "react";
import { useDispatch, useGame } from "./store/store";
import { action } from "./model/reducer";
import type { ScreenId } from "./model/types";
import { BottomNav, type NavItem } from "./components/Shell";
import { Button } from "./ui";
import { HomeScreen } from "./screens/HomeScreen";
import { NewCharacterScreen } from "./screens/NewCharacterScreen";
import { JoinScreen } from "./screens/JoinScreen";
import { CreatePartyScreen } from "./screens/CreatePartyScreen";
import { LobbyScreen } from "./screens/LobbyScreen";
import { TableScreen } from "./screens/TableScreen";
import { CharacterScreen } from "./screens/CharacterScreen";
import { BattleScreen } from "./screens/BattleScreen";
import { JournalScreen } from "./screens/JournalScreen";
import { StatsScreen } from "./screens/StatsScreen";
import { RulesScreen } from "./screens/RulesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { ModalHost } from "./screens/ModalHost";

const SCREENS: Record<ScreenId, () => JSX.Element> = {
  home: HomeScreen,
  "new-character": NewCharacterScreen,
  join: JoinScreen,
  "create-party": CreatePartyScreen,
  lobby: LobbyScreen,
  player: TableScreen,
  admin: TableScreen,
  character: CharacterScreen,
  battle: BattleScreen,
  journal: JournalScreen,
  stats: StatsScreen,
  rules: RulesScreen,
  settings: SettingsScreen,
};

const NAV_SCREENS: ScreenId[] = [];

function navItems(role: "admin" | "player"): NavItem[] {
  return [
    { id: "player", label: "Игра" },
    ...(role === "admin" ? [{ id: "admin", label: "Админ" }] : [{ id: "rules", label: "Справка" }]),
    { id: "battle", label: "Бой" },
    { id: "journal", label: "Журнал" },
    { id: "settings", label: "Настройки" },
  ];
}

export function App() {
  const state = useGame();
  const dispatch = useDispatch();

  // Реальный таймер: тик каждую секунду, пока идёт отсчёт.
  useEffect(() => {
    if (!state.timerRunning) return;
    const id = setInterval(() => dispatch(action.tickTimer()), 1000);
    return () => clearInterval(id);
  }, [state.timerRunning, dispatch]);

  // Автосброс тоста.
  useEffect(() => {
    if (!state.toast) return;
    const id = setTimeout(() => dispatch(action.clearToast()), 2500);
    return () => clearTimeout(id);
  }, [state.toast, dispatch]);

  const Screen = SCREENS[state.screen] ?? HomeScreen;
  const showNav = NAV_SCREENS.includes(state.screen);
  const hasBottomDock =
    state.screen === "admin" ||
    state.screen === "player" ||
    state.screen === "battle" ||
    state.screen === "journal" ||
    (state.partyStarted &&
      (state.screen === "stats" || state.screen === "rules" || state.screen === "settings"));

  return (
    <div className="app-shell app-frame">
      <Screen />
      {state.toast ? (
        <div
          className={hasBottomDock ? "tavern-toast tavern-toast--above-dock" : "tavern-toast"}
          role="status"
        >
          {state.toast}
        </div>
      ) : null}
      <ModalHost />

      {state.partyStarted &&
      state.screen !== "home" &&
      state.screen !== "create-party" &&
      state.screen !== "join" &&
      state.screen !== "lobby" &&
      state.screen !== "admin" &&
      state.screen !== "player" &&
      state.screen !== "character" &&
      state.screen !== "battle" &&
      state.screen !== "journal" &&
      state.screen !== "stats" &&
      state.screen !== "rules" &&
      state.screen !== "settings" ? (
        <div className="dice-toolbar" role="group" aria-label="Кубик d6">
          <Button
            variant="primary"
            aria-label="Бросить кубик d6"
            onClick={() => dispatch(action.rollDice())}
          >
            Бросить d6
          </Button>
        </div>
      ) : null}

      {showNav ? (
        <BottomNav
          items={navItems(state.role)}
          active={state.screen}
          onSelect={(id) => dispatch(action.go(id as ScreenId))}
        />
      ) : null}
    </div>
  );
}
