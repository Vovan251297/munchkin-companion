import { useEffect, useRef, useState } from "react";
import { useDispatch, useGame } from "./store/store";
import { action } from "./model/reducer";
import type { ScreenId } from "./model/types";
import { TavernDiceOverlay } from "./components/tavern";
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
import { LanProvider, parseLanInvite } from "./net";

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

export function App() {
  const state = useGame();
  const dispatch = useDispatch();
  const [rollNonce, setRollNonce] = useState(0);
  const inviteHandledRef = useRef(false);

  // Автопереход на экран подключения при открытии по QR-ссылке (?lan=...&room=...).
  useEffect(() => {
    if (inviteHandledRef.current) return;
    inviteHandledRef.current = true;
    if (typeof window === "undefined") return;
    const invite = parseLanInvite(window.location.search);
    if (invite && state.screen === "home") {
      dispatch(action.go("join"));
    }
  }, [dispatch, state.screen]);

  let latestDiceEventId: string | null = null;
  for (let i = state.events.length - 1; i >= 0; i -= 1) {
    if (state.events[i].kind === "dice") {
      latestDiceEventId = state.events[i].id;
      break;
    }
  }
  const prevDiceEventIdRef = useRef<string | null>(latestDiceEventId);

  useEffect(() => {
    if (latestDiceEventId && latestDiceEventId !== prevDiceEventIdRef.current) {
      prevDiceEventIdRef.current = latestDiceEventId;
      setRollNonce((n) => n + 1);
    } else if (!latestDiceEventId) {
      prevDiceEventIdRef.current = null;
    }
  }, [latestDiceEventId]);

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
  const hasBottomDock =
    state.screen === "admin" ||
    state.screen === "player" ||
    state.screen === "battle" ||
    state.screen === "journal" ||
    (state.partyStarted &&
      (state.screen === "stats" || state.screen === "rules" || state.screen === "settings"));

  return (
    <LanProvider>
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
        <TavernDiceOverlay value={state.diceValue} rollNonce={rollNonce} />
      </div>
    </LanProvider>
  );
}
