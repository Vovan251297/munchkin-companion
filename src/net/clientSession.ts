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
  type RoomSnapshot,
} from "./protocol";
import type { LanClientTransport } from "./transport";

export type LanStatus = "idle" | "connecting" | "connected" | "disconnected" | "error";

export interface ClientSessionOptions {
  transport: LanClientTransport;
  roomCode: string;
  playerId: string;
  playerName: string;
  onSnapshot: (snapshot: RoomSnapshot) => void;
  onError?: (code: LanErrorCode, message: string) => void;
  onStatusChange?: (status: LanStatus) => void;
}

export interface ClientSession {
  connect(): void;
  disconnect(): void;
  sendIntent(intent: PlayerIntent): void;
  getStatus(): LanStatus;
  getLastRevision(): number;
  stop(): void;
}

export function createClientSession(options: ClientSessionOptions): ClientSession {
  const { transport, roomCode, playerId, playerName, onSnapshot, onError, onStatusChange } = options;
  let status: LanStatus = "idle";
  let lastRevision = -1;

  const setStatus = (next: LanStatus): void => {
    if (status === next) return;
    status = next;
    onStatusChange?.(next);
  };

  const reportError = (code: LanErrorCode, message: string): void => {
    onError?.(code, message);
  };

  const acceptSnapshot = (snapshot: RoomSnapshot): void => {
    if (snapshot.revision <= lastRevision) return;
    lastRevision = snapshot.revision;
    onSnapshot(snapshot);
  };

  const handleMessage = (raw: string): void => {
    const msg = parseHostMessage(raw);
    if (!msg) {
      const version = readLanVersion(raw);
      reportError(
        version !== null && version !== LAN_PROTOCOL_VERSION ? "PROTOCOL_MISMATCH" : "INVALID_MESSAGE",
        "Некорректный пакет от хоста",
      );
      return;
    }

    if (msg.type === "welcome") {
      if (msg.roomCode.trim().toUpperCase() !== roomCode.trim().toUpperCase()) {
        setStatus("error");
        reportError("WRONG_ROOM_CODE", "Хост отвечает из другой комнаты");
        return;
      }
      setStatus("connected");
      acceptSnapshot(msg.snapshot);
      return;
    }
    if (msg.type === "snapshot") {
      acceptSnapshot(msg.snapshot);
      return;
    }
    if (msg.type === "error") {
      // FORBIDDEN — восстанавливаемое состояние: сессия остаётся живой.
      reportError(msg.code, msg.message);
    }
    // pong не требует действий: проверка связи занимается таймингами вне ядра.
  };

  const unsubscribers = [
    transport.onOpen(() => {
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
      if (status !== "idle") setStatus("disconnected");
    }),
    transport.onError((error) => {
      setStatus("error");
      reportError("HOST_CLOSED", error instanceof Error ? error.message : "Ошибка транспорта");
    }),
  ];

  return {
    connect: () => {
      setStatus("connecting");
      transport.connect();
    },
    disconnect: () => {
      transport.close();
      setStatus("disconnected");
    },
    sendIntent: (intent) => {
      if (status !== "connected") return;
      transport.send(encodeLanMessage({ v: LAN_PROTOCOL_VERSION, type: "intent", playerId, intent }));
    },
    getStatus: () => status,
    getLastRevision: () => lastRevision,
    stop: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      transport.close();
      setStatus("disconnected");
    },
  };
}
