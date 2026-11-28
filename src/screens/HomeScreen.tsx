import { useDispatch, useGame } from "../store/store";
import { action } from "../model/reducer";
import { logoLockupUrl } from "../assets/tavern";
import {
  BookIcon,
  GearIcon,
  GoldDivider,
  PlayIcon,
  ScrollIcon,
  TavernButton,
  TavernShell,
  WifiIcon,
} from "../components/tavern";

export function HomeScreen() {
  const state = useGame();
  const dispatch = useDispatch();

  const hasActiveParty = state.partyStarted && state.characters.length > 0;
  const continueTarget = state.battle
    ? "battle"
    : state.role === "admin"
      ? "admin"
      : "player";

  return (
    <TavernShell headerVariant="hero" className="tavern-home">
      <h1 className="tavern-sr-only">Munchkin Companion</h1>

      <div className="tavern-home-brand">
        <img
          src={logoLockupUrl}
          alt="Munchkin Companion"
          className="tavern-home-logo"
        />
      </div>

      <GoldDivider className="tavern-home-divider" />

      {hasActiveParty && (
        <button
          type="button"
          className="tavern-home-continue"
          onClick={() => dispatch(action.go(continueTarget))}
        >
          Продолжить партию
        </button>
      )}

      <nav className="tavern-home-menu" aria-label="Главное меню">
        <TavernButton
          variant="primary"
          icon={<PlayIcon size={24} />}
          onClick={() => dispatch(action.go("create-party"))}
        >
          Создать партию
        </TavernButton>

        <TavernButton
          variant="parchment"
          icon={<WifiIcon size={24} />}
          onClick={() => dispatch(action.go("join"))}
        >
          Подключиться
        </TavernButton>

        <TavernButton
          variant="parchment"
          icon={<ScrollIcon size={24} />}
          onClick={() => {
            dispatch(action.setStatsTab("all"));
            dispatch(action.go("stats"));
          }}
        >
          История партий
        </TavernButton>

        <TavernButton
          variant="parchment"
          icon={<BookIcon size={24} />}
          onClick={() => dispatch(action.go("rules"))}
        >
          Справочник
        </TavernButton>

        <TavernButton
          variant="parchment"
          icon={<GearIcon size={24} />}
          onClick={() => dispatch(action.go("settings"))}
        >
          Настройки
        </TavernButton>
      </nav>
    </TavernShell>
  );
}
