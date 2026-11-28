import type { ReactNode } from "react";

export interface TavernShellProps {
  headerVariant?: "hero" | "compact" | "none";
  className?: string;
  children: ReactNode;
}

export function TavernShell({
  headerVariant = "compact",
  className,
  children,
}: TavernShellProps) {
  const shellClass = ["tavern-shell", className].filter(Boolean).join(" ");

  return (
    <div className={shellClass} data-header-variant={headerVariant}>
      {headerVariant !== "none" && (
        <div
          className={`tavern-shell-header tavern-shell-header--${headerVariant}`}
          aria-hidden="true"
        />
      )}
      <div className="tavern-shell-content">{children}</div>
    </div>
  );
}
