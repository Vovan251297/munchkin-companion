// Компактный индикатор состояния LAN-связи для игровых экранов.
// Показывается только в активной LAN-сессии и только когда есть проблема:
// при стабильном соединении экран не загромождается.
import { WifiIcon } from "./icons";

export type LanBannerStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export interface LanStatusBannerProps {
  /** Активна ли LAN-сессия (хост или клиент). */
  active: boolean;
  /** true для клиента, false для хоста. */
  isClient: boolean;
  status: LanBannerStatus;
  /** Ручной ресинк: кнопка «Обновить» при потере связи.
   *  На хосте не используется: комнатой управляет он сам. */
  onResync?: () => void;
}

export function LanStatusBanner({ active, isClient, status, onResync }: LanStatusBannerProps) {
  // Стабильная связь не занимает место на экране.
  if (!active || status === "connected") return null;

  const problem = status === "reconnecting" || status === "disconnected" || status === "error";
  const text = isClient
    ? status === "reconnecting"
      ? "Переподключение к хосту…"
      : status === "connecting"
        ? "Подключение к хосту…"
        : status === "disconnected" || status === "error"
          ? "Связь с хостом потеряна"
          : "Ожидание хоста…"
    : status === "connecting" || status === "reconnecting"
      ? "Перезапуск LAN-сервера…"
      : "LAN-сервер недоступен";

  return (
    <div
      className={`tavern-lan-banner${problem ? " tavern-lan-banner--warn" : ""}`}
      role="status"
      data-testid="lan-status-banner"
    >
      <WifiIcon size={16} className="tavern-lan-banner-icon" />
      <span className="tavern-lan-banner-text">{text}</span>
      {problem && isClient && onResync && (
        <button type="button" className="tavern-lan-banner-btn" onClick={onResync}>
          Обновить
        </button>
      )}
    </div>
  );
}
