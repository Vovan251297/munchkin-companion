import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  LanProvider,
  consumePendingNativeInviteUrl,
  minimizeNativeApp,
  parseLanInvite,
  resolveHardwareBackAction,
  setNativeKeepScreenOn,
  setPendingInvite,
  subscribeNativeBackButton,
  subscribeNativeInviteUrl,
  useSafeLan,
} from "./net";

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
  return (
    <LanProvider>
      <AppContent />
    </LanProvider>
  );
}

function AppContent() {
  const state = useGame();
  const dispatch = useDispatch();
  const lan = useSafeLan();
  const [rollNonce, setRollNonce] = useState(0);
  // Закрытие чужим игроком действует только локально: запоминаем id броска,
  // а новый бросок с другим id снова показывается всем.
  const [dismissedRollId, setDismissedRollId] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const diceOverlayOpen = state.diceRoll !== null && state.diceRoll.id !== dismissedRollId;
  const diceOverlayOpenRef = useRef(diceOverlayOpen);
  diceOverlayOpenRef.current = diceOverlayOpen;

  // Закрытие бросившим убирает активный бросок из состояния комнаты:
  // у хоста — напрямую, у клиента — LAN-интентом с проверкой авторства.
  const dismissDice = useCallback(() => {
    const roll = stateRef.current.diceRoll;
    if (!roll) return;
    if (roll.rollerId === stateRef.current.localPlayerId) {
      dispatch(action.dismissDice(roll.id));
    }
    setDismissedRollId(roll.id);
  }, [dispatch]);
  const dismissDiceRef = useRef(dismissDice);
  dismissDiceRef.current = dismissDice;

  // Deep link: Web ?lan=...&room=..., Android munchkin-lan:// из Intent и живых событий.
  useEffect(() => {
    let cancelled = false;
    const handleInvite = (raw: string) => {
      if (cancelled) return;
      const invite = parseLanInvite(raw);
      if (!invite) return;
      setPendingInvite(invite);
      dispatch(action.go("join"));
    };

    if (typeof window !== "undefined" && stateRef.current.screen === "home") {
      handleInvite(window.location.search);
    }

    void consumePendingNativeInviteUrl().then((url) => {
      if (url) handleInvite(url);
    });
    const unsubscribeInvite = subscribeNativeInviteUrl(handleInvite);
    const unsubscribeBack = subscribeNativeBackButton(() => {
      if (diceOverlayOpenRef.current) {
        dismissDiceRef.current();
        return;
      }
      const next = resolveHardwareBackAction(stateRef.current);
      if (next === null) return;
      if (next === "closeModal") dispatch(action.closeModal());
      else if (next === "minimize") minimizeNativeApp();
      else dispatch(action.go(next));
    });

    return () => {
      cancelled = true;
      unsubscribeInvite();
      unsubscribeBack();
    };
  }, [dispatch]);

  // Экран не гаснет, пока хостится LAN-комната или идёт активная партия.
  useEffect(() => {
    setNativeKeepScreenOn(lan.mode === "host" || (state.partyStarted && state.screen !== "home"));
    return () => setNativeKeepScreenOn(false);
  }, [lan.mode, state.partyStarted, state.screen]);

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

  // Активный бросок из снимка комнаты показывается и после перезапуска
  // приложения, когда счётчик анимации ещё равен нулю.
  useEffect(() => {
    if (state.diceRoll && rollNonce === 0) setRollNonce(1);
  }, [state.diceRoll, rollNonce]);

  // Реальный таймер: тик каждую секунду, пока идёт отсчёт.
  useEffect(() => {
    if (!state.timerRunning) return;
    const id = setInterval(() => dispatch(action.tickTimer()), 1000);
    return () => clearInterval(id);
  }, [state.timerRunning, dispatch]);

  // Сброс старого тоста при переходе на другой экран. Уведомление о закрытии
  // комнаты хостом не сбрасываем: оно появляется одновременно с переходом на home.
  const prevScreenRef = useRef(state.screen);
  useEffect(() => {
    if (prevScreenRef.current !== state.screen) {
      prevScreenRef.current = state.screen;
      if (state.toast && state.toast !== "Хост удалил партию") dispatch(action.clearToast());
    }
  }, [state.screen, state.toast, dispatch]);

  // Возврат приложения/вкладки на передний план: запрашиваем полный снимок,
  // а если соединение успело умереть — клиент запускает переподключение.
  const requestSyncRef = useRef(lan.requestSync);
  requestSyncRef.current = lan.requestSync;
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") requestSyncRef.current();
    };
    const onOnline = () => requestSyncRef.current();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, []);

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

  const visibleToast =
    state.toast && !state.toast.startsWith("Кубик d6:") ? state.toast : "";

  return (
    <div className="app-shell app-frame">
      <Screen />
      {visibleToast ? (
        <div
          className={hasBottomDock ? "tavern-toast tavern-toast--above-dock" : "tavern-toast"}
          role="status"
        >
          {visibleToast}
        </div>
      ) : null}
      <ModalHost />
      <TavernDiceOverlay
        value={state.diceRoll?.value ?? state.diceValue}
        rollNonce={rollNonce}
        open={diceOverlayOpen}
        onDismiss={dismissDice}
      />
    </div>
  );
}
