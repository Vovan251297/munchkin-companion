import { DiceIcon } from "./icons";
import { DicePipGrid } from "./TavernDiceOverlay";

export type TavernDiceBarProps = {
  onRoll: () => void;
  lastRoll?: number | null;
  label?: string;
  disabled?: boolean;
  className?: string;
};

export function TavernDiceBar({
  onRoll,
  lastRoll,
  label = "Бросить d6",
  disabled = false,
  className,
}: TavernDiceBarProps) {
  const barClass = ["tavern-dice-bar", className].filter(Boolean).join(" ");
  const hasValidRoll =
    lastRoll !== undefined && lastRoll !== null && lastRoll >= 1 && lastRoll <= 6;
  const accessibleLabel = hasValidRoll
    ? `${label}, последнее значение: ${lastRoll}`
    : label;

  return (
    <div className={barClass} role="group" aria-label="Кубик d6">
      <button
        type="button"
        className="tavern-dice-bar-btn tavern-dice-fab"
        aria-label={accessibleLabel}
        data-dice-value={hasValidRoll ? lastRoll : undefined}
        disabled={disabled}
        onClick={onRoll}
      >
        {hasValidRoll ? (
          <>
            <span
              className="tavern-dice-mini tavern-dice-fab-face"
              data-face={lastRoll}
              aria-hidden="true"
            >
              <DicePipGrid
                face={lastRoll}
                className="tavern-dice-mini-pips"
                pipClassName="tavern-dice-mini-pip"
              />
            </span>
            <span className="tavern-dice-fab-badge" aria-hidden="true">
              {lastRoll}
            </span>
          </>
        ) : (
          <DiceIcon size={26} className="tavern-dice-bar-icon" />
        )}
      </button>
    </div>
  );
}
