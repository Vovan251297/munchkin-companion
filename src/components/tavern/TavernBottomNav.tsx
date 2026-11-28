import type { ReactNode } from "react";

export type TavernNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  badge?: string | number;
  disabled?: boolean;
  onClick: () => void;
};

export type TavernBottomNavProps = {
  items: TavernNavItem[];
  ariaLabel?: string;
  className?: string;
};

export function TavernBottomNav({
  items,
  ariaLabel = "Навигация партии",
  className,
}: TavernBottomNavProps) {
  const navClass = ["tavern-bottom-nav", className].filter(Boolean).join(" ");

  return (
    <nav className={navClass} aria-label={ariaLabel}>
      {items.map((item) => {
        const itemClass = [
          "tavern-bottom-nav-item",
          item.active ? "tavern-bottom-nav-item--active" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <button
            key={item.id}
            type="button"
            className={itemClass}
            aria-current={item.active ? "page" : undefined}
            disabled={item.disabled}
            onClick={item.onClick}
          >
            <span className="tavern-bottom-nav-icon" aria-hidden="true">
              {item.icon}
              {item.badge !== undefined && item.badge !== "" && (
                <span className="tavern-bottom-nav-badge">{item.badge}</span>
              )}
            </span>
            <span className="tavern-bottom-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
