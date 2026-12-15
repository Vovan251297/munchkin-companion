import { useLan, type LanApi } from "./lanContext";

/** Разобранное приглашение, пришедшее через deep link или query-строку. */
export interface LanInvite {
  endpoint?: string;
  roomCode?: string;
}

const OFFLINE_LAN: LanApi = {
  mode: "offline",
  status: "idle",
  endpoint: "",
  connectedPeers: 0,
  lastError: null,
  startHosting: () => {},
  connectToHost: () => {},
  disconnectLan: () => {},
  requestSync: () => {},
  closeRoom: async () => {},
};

/**
 * Безопасная обёртка над useLan: в приложении работает через LanProvider,
 * а в изолированных unit-тестах без провайдера возвращает офлайн-заглушку.
 */
export function useSafeLan(): LanApi {
  try {
    return useLan();
  } catch {
    return OFFLINE_LAN;
  }
}

export function normalizeWsEndpoint(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  let normalized = trimmed;
  if (/^https:\/\//i.test(normalized)) {
    normalized = `wss://${normalized.slice(8)}`;
  } else if (/^http:\/\//i.test(normalized)) {
    normalized = `ws://${normalized.slice(7)}`;
  } else if (!/^wss?:\/\//i.test(normalized)) {
    normalized = `ws://${normalized}`;
  }

  return normalized.replace(/\/+$/, "");
}

export function getDefaultLanEndpoint(locationLike?: {
  hostname?: string;
  protocol?: string;
}): string {
  const host = locationLike?.hostname?.trim() || "127.0.0.1";
  return `ws://${host}:8787`;
}

export function buildLanInviteUrl(options: {
  endpoint: string;
  roomCode: string;
  origin?: string;
}): string {
  const normalizedEndpoint = normalizeWsEndpoint(options.endpoint);
  const code = options.roomCode.trim().toUpperCase();
  const query = `lan=${encodeURIComponent(normalizedEndpoint)}&room=${encodeURIComponent(code)}`;
  const origin = options.origin?.trim();

  if (origin && origin !== "null") {
    return `${origin.replace(/\/+$/, "")}/?${query}`;
  }
  return `munchkin-lan://join?${query}`;
}

export function parseLanInvite(input: string): LanInvite | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const extractFromParams = (params: URLSearchParams) => {
    const rawLan = params.get("lan")?.trim() ?? "";
    const rawRoom = params.get("room")?.trim().toUpperCase() ?? "";
    const endpoint = rawLan ? normalizeWsEndpoint(rawLan) : undefined;
    const roomCode = rawRoom || undefined;
    if (!endpoint && !roomCode) return null;
    return {
      ...(endpoint ? { endpoint } : {}),
      ...(roomCode ? { roomCode } : {}),
    };
  };

  if (trimmed.startsWith("?")) {
    return extractFromParams(new URLSearchParams(trimmed.slice(1)));
  }

  if (/^(https?|wss?|munchkin-lan):\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const fromQuery = extractFromParams(url.searchParams);
      if (fromQuery) return fromQuery;
      if (/^wss?:$/i.test(url.protocol) && url.host) {
        return { endpoint: normalizeWsEndpoint(trimmed) };
      }
      return null;
    } catch {
      return null;
    }
  }

  if (trimmed.includes("lan=") || trimmed.includes("room=")) {
    const qIdx = trimmed.indexOf("?");
    const search = qIdx >= 0 ? trimmed.slice(qIdx + 1) : trimmed;
    return extractFromParams(new URLSearchParams(search));
  }

  if (/^[a-zA-Z0-9.-]+:\d{2,5}$/.test(trimmed)) {
    return { endpoint: normalizeWsEndpoint(trimmed) };
  }

  return null;
}

// In-memory буфер для нативного deep link: MainActivity получает Intent,
// App.tsx разбирает его и сохраняет здесь, а JoinScreen подхватывает при монтировании.
let pendingInvite: LanInvite | null = null;

export function setPendingInvite(invite: LanInvite | string | null | undefined): void {
  if (!invite) {
    pendingInvite = null;
    return;
  }
  const parsed = typeof invite === "string" ? parseLanInvite(invite) : invite;
  pendingInvite = parsed ? { ...parsed } : null;
}

export function getPendingInvite(): LanInvite | null {
  return pendingInvite ? { ...pendingInvite } : null;
}

export function clearPendingInvite(): void {
  pendingInvite = null;
}
