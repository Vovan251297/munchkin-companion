// Нативный хост Android: обёртка локального Capacitor-плагина LanServer
// в уже существующий интерфейс LanHostTransport. В Web этот модуль не используется.
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { LanHostTransport } from "./transport";

export interface LanServerStartInfo {
  endpoint: string;
  ips: string[];
  port: number;
}

export interface LanServerPluginApi {
  start(options?: { port?: number }): Promise<LanServerStartInfo>;
  stop(): Promise<void>;
  sendTo(options: { peerId: string; payload: string }): Promise<void>;
  broadcast(options: { payload: string }): Promise<void>;
  disconnect(options: { peerId: string }): Promise<void>;
  addListener(
    eventName: string,
    listenerFunc: (data: Record<string, unknown>) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

const lanServerPlugin = registerPlugin<LanServerPluginApi>("LanServer");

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

/** Нативный сервер доступен только в APK Android, не в браузере и не на iOS. */
export function isNativeLanHostAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

/** Аккуратно достаёт порт из `ws://host:8787`, `host:9000` и т.п. */
export function parsePortFromEndpoint(endpoint?: string, fallbackPort = 8787): number {
  const trimmed = endpoint?.trim() ?? "";
  const match = /^(?:wss?:\/\/)?(?:\[[^\]]+\]|[^:/?#]+):(\d+)(?:[/?#]|$)/i.exec(trimmed);
  if (!match) return fallbackPort;
  const port = Number(match[1]);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : fallbackPort;
}

export interface NativeLanHostTransportOptions {
  port?: number;
  plugin?: LanServerPluginApi;
  onStarted?: (info: LanServerStartInfo) => void;
  onError?: (message: string) => void;
}

export function createNativeLanHostTransport(
  options: NativeLanHostTransportOptions = {},
): LanHostTransport & { onOpen(handler: () => void): () => void } {
  const plugin = options.plugin ?? lanServerPlugin;
  const connectEvents = new Emitter<[string]>();
  const disconnectEvents = new Emitter<[string]>();
  const messageEvents = new Emitter<[string, string]>();
  const openEvents = new Emitter<[]>();
  const handles: PluginListenerHandle[] = [];
  const peers = new Set<string>();
  let started = false;
  let stopped = false;

  const reportError = (error: unknown): void => {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : "Ошибка нативного LAN-сервера";
    options.onError?.(message);
  };

  const safely = (pending: Promise<unknown>): void => {
    void pending.catch(reportError);
  };

  const listen = (eventName: string, handler: (data: Record<string, unknown>) => void): void => {
    try {
      const pending = plugin.addListener(eventName, handler);
      pending.then((handle) => handles.push(handle)).catch(reportError);
    } catch (error) {
      reportError(error);
    }
  };

  listen("peerConnect", (data) => {
    if (typeof data.peerId !== "string") return;
    peers.add(data.peerId);
    connectEvents.emit(data.peerId);
  });
  listen("peerDisconnect", (data) => {
    if (typeof data.peerId !== "string") return;
    peers.delete(data.peerId);
    disconnectEvents.emit(data.peerId);
  });
  listen("peerMessage", (data) => {
    if (typeof data.peerId !== "string" || typeof data.payload !== "string") return;
    messageEvents.emit(data.peerId, data.payload);
  });
  listen("serverError", (data) => {
    reportError(typeof data.message === "string" ? data.message : "Ошибка нативного LAN-сервера");
  });

  return {
    start: () => {
      if (started) return;
      started = true;
      stopped = false;
      safely(
        plugin.start({ port: options.port ?? parsePortFromEndpoint() }).then((info) => {
          if (stopped) return;
          options.onStarted?.(info);
          openEvents.emit();
        }),
      );
    },
    stop: () => {
      if (!started) return;
      started = false;
      stopped = true;
      const pendingHandles = handles.splice(0);
      for (const handle of pendingHandles) safely(handle.remove());
      for (const peerId of [...peers]) disconnectEvents.emit(peerId);
      peers.clear();
      safely(plugin.stop());
    },
    sendTo: (peerId, raw) => {
      if (!started) return;
      safely(plugin.sendTo({ peerId, payload: raw }));
    },
    broadcast: (raw) => {
      if (!started) return;
      safely(plugin.broadcast({ payload: raw }));
    },
    disconnect: (peerId) => {
      if (!started) return;
      safely(plugin.disconnect({ peerId }));
    },
    onPeerConnect: (handler) => connectEvents.on(handler),
    onPeerDisconnect: (handler) => disconnectEvents.on(handler),
    onPeerMessage: (handler) => messageEvents.on(handler),
    onOpen: (handler) => openEvents.on(handler),
  };
}
