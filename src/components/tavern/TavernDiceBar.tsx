import { DiceIcon } from "./icons";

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
          d6: {lastRoll}
        </span>
      )}
    </div>
  );
}
