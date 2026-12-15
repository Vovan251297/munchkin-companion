// Нативный хост Android: обёртка локального Capacitor-плагина LanServer
// в уже существующий интерфейс LanHostTransport. В Web этот модуль не используется.
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { GameState, ScreenId } from "../model/types";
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
  consumePendingInviteUrl(): Promise<{ url?: string | null } | null>;
  setKeepScreenOn(options: { enabled: boolean }): Promise<void>;
  minimizeApp(): Promise<void>;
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

  const dropPeer = (peerId: string): void => {
    if (!peers.delete(peerId)) return;
    disconnectEvents.emit(peerId);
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
      try {
        void plugin.sendTo({ peerId, payload: raw }).catch((error) => {
          // Мёртвый пир больше не должен участвовать в следующих рассылках.
          reportError(error);
          dropPeer(peerId);
        });
      } catch (error) {
        reportError(error);
        dropPeer(peerId);
      }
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

/** Результат системной кнопки «Назад»: экран для перехода, закрытие модалки, сворачивание или игнор. */
export type NativeBackAction = ScreenId | "closeModal" | "minimize" | null;

/**
 * Чистая маршрутизация Back. Блокирующее предупреждение о проклятии не закрывается
 * системной кнопкой — игрок обязан подтвердить его вручную.
 */
export function resolveHardwareBackAction(
  state: Pick<GameState, "screen" | "role" | "partyStarted" | "modal">,
): NativeBackAction {
  if (state.modal && state.modal.kind !== "none") {
    return state.modal.kind === "curse-alert" ? null : "closeModal";
  }

  const tableScreen: ScreenId = state.role === "admin" ? "admin" : "player";
  switch (state.screen) {
    case "home":
      return "minimize";
    case "create-party":
    case "join":
    case "lobby":
    case "admin":
    case "player":
      return "home";
    case "character":
      return state.partyStarted ? tableScreen : "lobby";
    case "battle":
    case "journal":
      return tableScreen;
    case "stats":
    case "rules":
    case "settings":
      return state.partyStarted ? tableScreen : "home";
    default:
      return "home";
  }
}

/**
 * Локальный перехват системной «Назад»: последний зарегистрированный обработчик
 * вызывается первым. Возврат `true` означает, что событие обработано экраном.
 */
export type NativeBackHandler = () => boolean;

const nativeBackHandlers = new Set<NativeBackHandler>();
const nativeBackSubscribers = new Emitter<[]>();

export function registerNativeBackHandler(handler: NativeBackHandler): () => void {
  nativeBackHandlers.add(handler);
  return () => {
    nativeBackHandlers.delete(handler);
  };
}

/** Сначала спрашиваем экраны, затем применяем обычную маршрутизацию приложения. */
export function dispatchNativeBack(): void {
  for (const handler of [...nativeBackHandlers].reverse()) {
    if (handler()) return;
  }
  nativeBackSubscribers.emit();
}

/** На Web/iOS все нативные хелперы безопасные no-op. */
export function setNativeKeepScreenOn(enabled: boolean): void {
  if (!isNativeLanHostAvailable()) return;
  try {
    void lanServerPlugin.setKeepScreenOn({ enabled }).catch(() => {});
  } catch {
    // Плагин может быть ещё не готов — экран просто останется в обычном режиме.
  }
}

export async function consumePendingNativeInviteUrl(): Promise<string | null> {
  if (!isNativeLanHostAvailable()) return null;
  try {
    const result = await lanServerPlugin.consumePendingInviteUrl();
    const url = result?.url;
    return typeof url === "string" && url.trim() ? url : null;
  } catch {
    return null;
  }
}

function subscribeNativeEvent(
  eventName: "inviteUrl" | "hardwareBack",
  handler: (data: Record<string, unknown>) => void,
): () => void {
  if (!isNativeLanHostAvailable()) return () => {};
  let handle: PluginListenerHandle | undefined;
  let disposed = false;
  try {
    void lanServerPlugin
      .addListener(eventName, handler)
      .then((nextHandle) => {
        if (disposed) void nextHandle.remove().catch(() => {});
        else handle = nextHandle;
      })
      .catch(() => {});
  } catch {
    // Подписка недоступна — приложение продолжает работать без нативных событий.
  }
  return () => {
    disposed = true;
    if (handle) void handle.remove().catch(() => {});
  };
}

export function subscribeNativeInviteUrl(cb: (url: string) => void): () => void {
  return subscribeNativeEvent("inviteUrl", (data) => {
    if (typeof data.url === "string" && data.url) cb(data.url);
  });
}

export function subscribeNativeBackButton(cb: () => void): () => void {
  const unsubscribeSubscribers = nativeBackSubscribers.on(cb);
  const unsubscribePlugin = subscribeNativeEvent("hardwareBack", () => dispatchNativeBack());
  return () => {
    unsubscribeSubscribers();
    unsubscribePlugin();
  };
}

export function minimizeNativeApp(): void {
  if (!isNativeLanHostAvailable()) return;
  try {
    void lanServerPlugin.minimizeApp().catch(() => {});
  } catch {
    // На Web сворачивать нечего.
  }
}
