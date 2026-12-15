// Контроллер клиента LAN: подключение, отправка разрешённых интентов и
// безопасное принятие снимков. Локальные поля устройства не перезаписываются
// функцией applyRoomSnapshot из protocol.ts.
import {
  LAN_PROTOCOL_VERSION,
  encodeLanMessage,
  parseHostMessage,
  readLanVersion,
  type LanErrorCode,
  type PlayerIntent,
  type RoomClosedReason,
  type RoomSnapshot,
} from "./protocol";
import type { LanClientTransport } from "./transport";

export type LanStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export interface ClientSessionOptions {
  transport: LanClientTransport;
  roomCode: string;
  playerId: string;
  playerName: string;
  onSnapshot: (snapshot: RoomSnapshot) => void;
  onError?: (code: LanErrorCode, message: string) => void;
  onStatusChange?: (status: LanStatus) => void;
  onRoomClosed?: (reason: RoomClosedReason, payload?: { winnerIds: string[]; winnerNames: string[] }) => void;
  /** Интервал отправки ping, мс. */
  heartbeatIntervalMs?: number;
  /** Таймаут отсутствия любого пакета от хоста, мс. */
  heartbeatTimeoutMs?: number;
  /** Алиасы для удобства тестов и интеграций. */
  pingIntervalMs?: number;
  pongTimeoutMs?: number;
  reconnectBaseDelayMs?: number;
  reconnectDelayMs?: number;
  reconnectMaxDelayMs?: number;
  autoReconnect?: boolean;
}

export interface ClientSession {
  connect(): void;
  disconnect(): void;
  sendIntent(intent: PlayerIntent): void;
  requestSync(): void;
  getStatus(): LanStatus;
  getLastRevision(): number;
  stop(): void;
}

function positive(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function unrefTimer(handle: unknown): void {
  const maybe = handle as { unref?: () => void } | null;
  if (maybe && typeof maybe.unref === "function") {
    try {
      maybe.unref();
    } catch {
      // В браузере/WebView unref может отсутствовать или быть недоступен.
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ошибка транспорта";
}

export function createClientSession(options: ClientSessionOptions): ClientSession {
  const { transport, roomCode, playerId, playerName, onSnapshot, onError, onStatusChange } = options;
  const heartbeatIntervalMs = positive(
    options.heartbeatIntervalMs ?? options.pingIntervalMs,
    4_000,
  );
  const heartbeatTimeoutMs = positive(
    options.heartbeatTimeoutMs ?? options.pongTimeoutMs,
    10_000,
  );
  const reconnectBaseDelayMs = positive(
    options.reconnectBaseDelayMs ?? options.reconnectDelayMs,
    500,
  );
  const reconnectMaxDelayMs = Math.max(
    reconnectBaseDelayMs,
    positive(options.reconnectMaxDelayMs, 8_000),
  );
  const autoReconnectSetting = options.autoReconnect !== false;

  let status: LanStatus = "idle";
  let lastRevision = -1;
  let opened = false;
  let stopped = true;
  let userDisconnected = false;
  let allowAutoReconnect = autoReconnectSetting;
  let suppressClose = false;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  const setStatus = (next: LanStatus): void => {
    if (status === next) return;
    status = next;
    onStatusChange?.(next);
  };

  const reportError = (code: LanErrorCode, message: string): void => {
    onError?.(code, message);
  };

  const clearReconnectTimer = (): void => {
    if (reconnectTimer === null) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const clearHeartbeatTimers = (): void => {
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const armWatchdog = (): void => {
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (stopped) return;
    watchdogTimer = setTimeout(() => {
      watchdogTimer = null;
      handleHeartbeatTimeout();
    }, heartbeatTimeoutMs);
    unrefTimer(watchdogTimer);
  };

  const sendPing = (): void => {
    if (!opened) return;
    transport.send(
      encodeLanMessage({
        v: LAN_PROTOCOL_VERSION,
        type: "ping",
        ts: Date.now(),
        lastRev: lastRevision,
      }),
    );
  };

  const sendSyncRequest = (): void => {
    if (!opened) return;
    transport.send(encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "syncRequest" }));
  };

  const startPingTimer = (): void => {
    if (pingTimer !== null) return;
    pingTimer = setInterval(() => {
      if (status === "connected" && opened) sendPing();
    }, heartbeatIntervalMs);
    unrefTimer(pingTimer);
  };

  const snapshotRevision = (snapshot: RoomSnapshot): number =>
    typeof snapshot.rev === "number" && Number.isFinite(snapshot.rev)
      ? snapshot.rev
      : snapshot.revision;

  const acceptSnapshot = (snapshot: RoomSnapshot): void => {
    const rev = snapshotRevision(snapshot);
    if (!Number.isFinite(rev) || rev <= lastRevision) return;
    lastRevision = rev;
    onSnapshot(snapshot);
  };

  const scheduleReconnect = (): void => {
    if (stopped || userDisconnected || !allowAutoReconnect) return;
    if (reconnectTimer !== null) return;
    const exponent = Math.min(reconnectAttempts, 6);
    const delay = Math.min(reconnectMaxDelayMs, reconnectBaseDelayMs * 2 ** exponent);
    reconnectAttempts += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      attemptReconnect();
    }, delay);
    unrefTimer(reconnectTimer);
  };

  const attemptReconnect = (): void => {
    if (stopped || userDisconnected || !allowAutoReconnect) return;
    if (opened) return;
    setStatus("reconnecting");
    // Переподключение всегда начинает с полного снимка, даже если хост
    // перезапустил сессию и его локальная ревизия меньше прежней.
    lastRevision = -1;
    armWatchdog();
    try {
      transport.connect();
    } catch (error) {
      reportError("HOST_CLOSED", errorMessage(error));
      scheduleReconnect();
    }
  };

  const handleHeartbeatTimeout = (): void => {
    if (stopped) return;
    clearHeartbeatTimers();
    if (opened) {
      suppressClose = true;
      try {
        transport.close();
      } catch {
        // Транспорт уже мог быть закрыт.
      } finally {
        suppressClose = false;
      }
      opened = false;
    }
    if (!allowAutoReconnect || userDisconnected) {
      setStatus("disconnected");
      return;
    }
    setStatus("reconnecting");
    scheduleReconnect();
  };

  const handleRoomClosed = (
    reason: RoomClosedReason,
    payload?: { winnerIds: string[]; winnerNames: string[] },
  ): void => {
    allowAutoReconnect = false;
    stopped = true;
    userDisconnected = true;
    clearReconnectTimer();
    clearHeartbeatTimers();
    if (opened) {
      suppressClose = true;
      try {
        transport.close();
      } catch {
        // Транспорт уже мог быть закрыт.
      } finally {
        suppressClose = false;
      }
      opened = false;
    }
    setStatus("disconnected");
    options.onRoomClosed?.(reason, payload);
  };

  const handleMessage = (raw: string): void => {
    if (stopped) return;
    // Любой пакет от хоста подтверждает, что соединение живо.
    armWatchdog();
    const msg = parseHostMessage(raw);
    if (!msg) {
      const version = readLanVersion(raw);
      reportError(
        version !== null && version !== LAN_PROTOCOL_VERSION
          ? "PROTOCOL_MISMATCH"
          : "INVALID_MESSAGE",
        "Некорректный пакет от хоста",
      );
      return;
    }

    if (msg.type === "welcome") {
      if (msg.roomCode.trim().toUpperCase() !== roomCode.trim().toUpperCase()) {
        allowAutoReconnect = false;
        clearReconnectTimer();
        setStatus("error");
        reportError("WRONG_ROOM_CODE", "Хост отвечает из другой комнаты");
        return;
      }
      reconnectAttempts = 0;
      clearReconnectTimer();
      setStatus("connected");
      acceptSnapshot(msg.snapshot);
      startPingTimer();
      sendSyncRequest();
      return;
    }
    if (msg.type === "snapshot") {
      acceptSnapshot(msg.snapshot);
      return;
    }
    if (msg.type === "error") {
      if (msg.code === "WRONG_ROOM_CODE" || msg.code === "PROTOCOL_MISMATCH") {
        allowAutoReconnect = false;
        clearReconnectTimer();
      }
      // FORBIDDEN — восстанавливаемое состояние: сессия остаётся живой.
      reportError(msg.code, msg.message);
      return;
    }
    if (msg.type === "roomClosed") {
      if (msg.reason === "party-finished") {
        handleRoomClosed(msg.reason, {
          winnerIds: msg.winnerIds ?? [],
          winnerNames: msg.winnerNames ?? [],
        });
      } else {
        handleRoomClosed(msg.reason);
      }
      return;
    }
    if (msg.type === "pong" && msg.rev > lastRevision && status === "connected") {
      // Подстраховка: если снимок новее известного не пришёл, просим его явно.
      sendSyncRequest();
    }
  };

  const unsubscribers = [
    transport.onOpen(() => {
      if (stopped) return;
      opened = true;
      armWatchdog();
      transport.send(
        encodeLanMessage({
          v: LAN_PROTOCOL_VERSION,
          type: "hello",
          roomCode,
          playerId,
          playerName,
        }),
      );
    }),
    transport.onMessage(handleMessage),
    transport.onClose(() => {
      opened = false;
      clearHeartbeatTimers();
      if (suppressClose) return;
      if (stopped || userDisconnected || !allowAutoReconnect) {
        setStatus("disconnected");
        return;
      }
      if (status !== "reconnecting") setStatus("disconnected");
      scheduleReconnect();
    }),
    transport.onError((error) => {
      reportError("HOST_CLOSED", errorMessage(error));
      if (status !== "reconnecting") setStatus("error");
      if (!opened && allowAutoReconnect && !stopped && !userDisconnected) {
        scheduleReconnect();
      }
    }),
  ];

  return {
    connect: () => {
      if (opened) return;
      stopped = false;
      userDisconnected = false;
      allowAutoReconnect = autoReconnectSetting;
      reconnectAttempts = 0;
      lastRevision = -1;
      clearReconnectTimer();
      clearHeartbeatTimers();
      setStatus("connecting");
      armWatchdog();
      try {
        transport.connect();
      } catch (error) {
        reportError("HOST_CLOSED", errorMessage(error));
        scheduleReconnect();
      }
    },
    disconnect: () => {
      allowAutoReconnect = false;
      userDisconnected = true;
      stopped = true;
      clearReconnectTimer();
      clearHeartbeatTimers();
      suppressClose = true;
      try {
        transport.close();
      } catch {
        // Закрытие уже закрытого транспорта безопасно.
      } finally {
        suppressClose = false;
      }
      opened = false;
      setStatus("disconnected");
    },
    sendIntent: (intent) => {
      if (status !== "connected") return;
      transport.send(encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "intent", playerId, intent }));
    },
    requestSync: () => {
      if (stopped || userDisconnected) return;
      if (status === "connected") {
        sendPing();
        sendSyncRequest();
        return;
      }
      if (!allowAutoReconnect) return;
      if (status === "reconnecting" || status === "disconnected" || status === "error") {
        clearReconnectTimer();
        attemptReconnect();
      }
    },
    getStatus: () => status,
    getLastRevision: () => lastRevision,
    stop: () => {
      allowAutoReconnect = false;
      stopped = true;
      userDisconnected = true;
      clearReconnectTimer();
      clearHeartbeatTimers();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      suppressClose = true;
      try {
        transport.close();
      } catch {
        // Транспорт мог быть уже закрыт.
      } finally {
        suppressClose = false;
      }
      opened = false;
      setStatus("disconnected");
    },
  };
}
