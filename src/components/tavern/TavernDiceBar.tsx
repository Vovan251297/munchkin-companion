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
  const hasValidRoll = lastRoll !== undefined && lastRoll !== null && lastRoll >= 1 && lastRoll <= 6;

  return (
    <div className={barClass} role="group" aria-label="Кубик d6">
      <button
        type="button"
        className="tavern-dice-bar-btn"
        disabled={disabled}
        onClick={onRoll}
      >
        <DiceIcon size={20} className="tavern-dice-bar-icon" />
        <span>{label}</span>
      </button>
      {lastRoll !== undefined && lastRoll !== null && (
        <span className="tavern-dice-bar-result" aria-live="polite">
          {hasValidRoll && (
            <span className="tavern-dice-mini" data-face={lastRoll} aria-hidden="true">
              <DicePipGrid
                face={lastRoll}
                className="tavern-dice-mini-pips"
                pipClassName="tavern-dice-mini-pip"
              />
            </span>
          )}
          <span>d6: {lastRoll}</span>
        </span>
      )}
    </div>
  );
}
