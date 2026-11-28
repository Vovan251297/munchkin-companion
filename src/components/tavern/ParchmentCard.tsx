import type { ReactNode } from "react";

export interface ParchmentCardProps {
  title?: string;
  className?: string;
  children: ReactNode;
}

export function ParchmentCard({ title, className, children }: ParchmentCardProps) {
  const cardClass = ["tavern-card", className].filter(Boolean).join(" ");

  return (
    <section className={cardClass}>
      {title && (
        <div className="tavern-card-header">
          <h2 className="tavern-card-title">{title}</h2>
          <div className="tavern-card-rule" aria-hidden="true" />
        </div>
      )}
      <div className="tavern-card-body">{children}</div>
    </section>
  );
}
