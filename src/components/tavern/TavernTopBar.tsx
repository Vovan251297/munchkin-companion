import type { ReactNode } from "react";
import { BackArrowIcon, GoldDivider } from "./icons";

export interface TavernTopBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function TavernTopBar({
  title,
  subtitle,
  onBack,
  backLabel = "Назад",
  rightSlot,
  children,
  className,
}: TavernTopBarProps) {
  const barClass = ["tavern-topbar", className].filter(Boolean).join(" ");

  return (
    <header className={barClass}>
      <div className="tavern-topbar-row">
        {onBack ? (
          <button
            type="button"
            className="tavern-topbar-back"
            onClick={onBack}
            aria-label={backLabel}
          >
            <BackArrowIcon size={24} />
          </button>
        ) : (
          <span className="tavern-topbar-spacer" aria-hidden="true" />
        )}
        <h1 className="tavern-topbar-title">{title}</h1>
        {rightSlot ? (
          <div className="tavern-topbar-right">{rightSlot}</div>
        ) : (
          <span className="tavern-topbar-spacer" aria-hidden="true" />
        )}
      </div>
      <GoldDivider className="tavern-topbar-divider" />
      {subtitle && <p className="tavern-topbar-subtitle">{subtitle}</p>}
      {children}
    </header>
  );
}
