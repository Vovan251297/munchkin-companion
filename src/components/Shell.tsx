// Каркас экранов: верхняя панель, нижняя навигация, таймеры.
import type { ReactNode } from "react";
import { Button } from "../ui";

export function ScreenShell({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={["screen", className].filter(Boolean).join(" ")}>{children}</section>;
}

export function TopBar({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="topbar">
      {onBack ? (
        <Button variant="ghost" onClick={onBack} aria-label="Назад">
          ←
        </Button>
      ) : (
        <span className="topbar-spacer" aria-hidden="true" />
      )}
      <div className="topbar-title">{title}</div>
      {right ?? <span className="topbar-spacer" aria-hidden="true" />}
    </header>
  );
}

export interface NavItem {
  id: string;
  label: string;
}

export function BottomNav({
  items,
  active,
  onSelect,
}: {
  items: NavItem[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className="bottom-nav" aria-label="Основная навигация">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={["nav-item", item.id === active ? "active" : ""].filter(Boolean).join(" ")}
          aria-current={item.id === active ? "page" : undefined}
          onClick={() => onSelect(item.id)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

export function TimerPanel({
  label,
  left,
  running,
  onToggle,
  onReset,
  onExtend,
  onStop,
  readOnly = false,
}: {
  label: string;
  left: string;
  running: boolean;
  onToggle: () => void;
  onReset: () => void;
  onExtend?: () => void;
  onStop?: () => void;
  readOnly?: boolean;
}) {
  return (
    <div className="card">
      <div className="row">
        <div>
          <div className="muted">Таймер: {label}</div>
          <strong className="timer-value" data-testid="timer-value">
            {left}
          </strong>
        </div>
        {readOnly ? (
          <span className="muted">Только просмотр</span>
        ) : (
          <div className="row">
            <Button variant="secondary" onClick={onToggle}>
              {running ? "Пауза" : "Старт"}
            </Button>
            {onExtend ? (
              <Button variant="secondary" onClick={onExtend} aria-label="Продлить таймер на 30 секунд">
                +30 с
              </Button>
            ) : null}
            {onStop ? (
              <Button variant="ghost" onClick={onStop} aria-label="Завершить таймер">
                Завершить
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onReset} aria-label="Сбросить таймер">
              ↺
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
