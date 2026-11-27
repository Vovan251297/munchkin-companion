// Небольшие презентационные компоненты без зависимости от UI-примитивов.
// Используют только согласованные CSS-хуки и семантическую разметку.

export function Portrait({ name }: { name: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span className="portrait" aria-hidden="true">
      {initial}
    </span>
  );
}

export function StatTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/** Индикатор наличия проклятия — крупный и заметный, но не единственный сигнал. */
export function CursePill({ text }: { text: string }) {
  return (
    <div className="pill-warning" role="status">
      <span aria-hidden="true">⚠</span>
      <span>{text}</span>
    </div>
  );
}
