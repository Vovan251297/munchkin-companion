// WebSocket-адаптеры ядра LAN: клиент (прозрачный для relay) и хост через relay.
// Зависят только от минимального интерфейса WebSocket, поэтому работают в
// браузере, WebView Android и в тестах с подставной реализацией.
import type { LanClientTransport, LanHostTransport } from "./transport";

type Handler<A extends unknown[]> = (...args: A) => void;

class Emitter<A extends unknown[]> {
  private readonly handlers = new Set<Handler<A>>();

  on(handler: Handler<A>): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  emit(...args: A): void {
    for (const handler of [...this.handlers]) handler(...args);
  }
}

export interface WebSocketEventLike {
  data?: unknown;
}

/** Минимальный контракт WebSocket, общий для браузера, WebView и тестов. */
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: WebSocketEventLike) => void): void;
  removeEventListener(type: string, listener: (event: WebSocketEventLike) => void): void;
}

export interface WebSocketConstructor {
  new (url: string): WebSocketLike;
}

const OPEN = 1;
const CONNECTING = 0;

function defaultWebSocket(): WebSocketConstructor {
  const impl = (globalThis as { WebSocket?: unknown }).WebSocket;
  if (typeof impl !== "function") {
    throw new Error("WebSocket недоступен в этой среде");
  }
  return impl as WebSocketConstructor;
}

/** Добавляет relay-параметры, если вызывающий их ещё не указал. */
export function withRelayQuery(url: string, role: "host" | "client", roomCode: string): string {
  const parts: string[] = [];
  if (!/[?&]role=/.test(url)) parts.push(`role=${role}`);
  if (!/[?&]room=/.test(url)) parts.push(`room=${encodeURIComponent(roomCode)}`);
  if (parts.length === 0) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${parts.join("&")}`;
}

/**
 * Клиентскийtransport: relay для него прозрачен, сообщения остаются чистыми
 * ClientMessage/HostMessage — так же, как при прямом подключении к APK хоста.
 */
export function createWebSocketClientTransport(
  url: string,
  WebSocketImpl: WebSocketConstructor = defaultWebSocket(),
): LanClientTransport {
  let socket: WebSocketLike | null = null;
  const messageEvents = new Emitter<[string]>();
  const openEvents = new Emitter<[]>();
  const closeEvents = new Emitter<[]>();
  const errorEvents = new Emitter<[unknown]>();

  const onOpen = (): void => openEvents.emit();
  const onMessage = (event: WebSocketEventLike): void => {
    if (typeof event.data === "string") messageEvents.emit(event.data);
  };
  const onClose = (): void => {
    socket = null;
    closeEvents.emit();
  };
  const onError = (event: WebSocketEventLike): void => errorEvents.emit(event);

  const detach = (target: WebSocketLike): void => {
    target.removeEventListener("open", onOpen);
    target.removeEventListener("message", onMessage);
    target.removeEventListener("close", onClose);
    target.removeEventListener("error", onError);
  };

  return {
    connect: () => {
      if (socket) return;
      try {
        const next = new WebSocketImpl(url);
        socket = next;
        next.addEventListener("open", onOpen);
        next.addEventListener("message", onMessage);
        next.addEventListener("close", onClose);
        next.addEventListener("error", onError);
      } catch (error) {
        errorEvents.emit(error);
      }
    },
    send: (raw) => {
      if (!socket || socket.readyState !== OPEN) return;
      try {
        socket.send(raw);
      } catch (error) {
        errorEvents.emit(error);
      }
    },
    close: () => {
      const current = socket;
      socket = null;
      if (!current) return;
      detach(current);
      try {
        if (current.readyState === CONNECTING || current.readyState === OPEN) current.close();
      } catch (error) {
        errorEvents.emit(error);
      }
      closeEvents.emit();
    },
    onMessage: (handler) => messageEvents.on(handler),
    onOpen: (handler) => openEvents.on(handler),
    onClose: (handler) => closeEvents.on(handler),
    onError: (handler) => errorEvents.on(handler),
  };
}

export type WebSocketRelayHostTransport = LanHostTransport & {
  onOpen(handler: () => void): () => void;
};

/**
 * Хост через локальный relay. Relay маршрутизирует peerId служебными пакетами,
 * а прикладные сообщения остаются теми же строками, что и в MemoryLanHub.
 */
export function createWebSocketRelayHostTransport(
  url: string,
  roomCode: string,
  WebSocketImpl: WebSocketConstructor = defaultWebSocket(),
): WebSocketRelayHostTransport {
  let socket: WebSocketLike | null = null;
  const peers = new Set<string>();
  const connectEvents = new Emitter<[string]>();
  const disconnectEvents = new Emitter<[string]>();
  const messageEvents = new Emitter<[string, string]>();
  const openEvents = new Emitter<[]>();

  const sendRelay = (payload: Record<string, unknown>): void => {
    if (!socket || socket.readyState !== OPEN) return;
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // Закрытый сокет не должен ронить рассылку.
    }
  };

  const onOpen = (): void => openEvents.emit();
  const onMessage = (event: WebSocketEventLike): void => {
    if (typeof event.data !== "string") return;
    let value: unknown;
    try {
      value = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!value || typeof value !== "object") return;
    const msg = value as Record<string, unknown>;
    if (msg.relay === "peer-join" && typeof msg.peerId === "string") {
      peers.add(msg.peerId);
      connectEvents.emit(msg.peerId);
    } else if (msg.relay === "peer-leave" && typeof msg.peerId === "string") {
      peers.delete(msg.peerId);
      disconnectEvents.emit(msg.peerId);
    } else if (
      msg.relay === "peer-msg" &&
      typeof msg.peerId === "string" &&
      typeof msg.payload === "string"
    ) {
      messageEvents.emit(msg.peerId, msg.payload);
    }
  };
  const onClose = (): void => {
    for (const peerId of [...peers]) disconnectEvents.emit(peerId);
    peers.clear();
    socket = null;
  };
  const onError = (): void => {
    // Ошибка сокета приведёт к close, который снимает всех пиров.
  };

  const detach = (target: WebSocketLike): void => {
    target.removeEventListener("open", onOpen);
    target.removeEventListener("message", onMessage);
    target.removeEventListener("close", onClose);
    target.removeEventListener("error", onError);
  };

  return {
    start: () => {
      if (socket) return;
      try {
        const next = new WebSocketImpl(withRelayQuery(url, "host", roomCode));
        socket = next;
        next.addEventListener("open", onOpen);
        next.addEventListener("message", onMessage);
        next.addEventListener("close", onClose);
        next.addEventListener("error", onError);
      } catch {
        // Хост остаётся в офлайн-режиме до повторной попытки.
      }
    },
    stop: () => {
      const current = socket;
      socket = null;
      if (current) {
        detach(current);
        try {
          if (current.readyState === CONNECTING || current.readyState === OPEN) current.close();
        } catch {
          // Игнорируем закрытие уже мёртвого сокета.
        }
      }
      onClose();
    },
    sendTo: (peerId, raw) => sendRelay({ relay: "send", peerId, payload: raw }),
    broadcast: (raw) => sendRelay({ relay: "broadcast", payload: raw }),
    disconnect: (peerId) => {
      sendRelay({ relay: "kick", peerId });
      peers.delete(peerId);
    },
    onPeerConnect: (handler) => connectEvents.on(handler),
    onPeerDisconnect: (handler) => disconnectEvents.on(handler),
    onPeerMessage: (handler) => messageEvents.on(handler),
    onOpen: (handler) => openEvents.on(handler),
  };
}
