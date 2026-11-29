import jsQR from "jsqr";
import { normalizeWsEndpoint, parseLanInvite } from "./lanInvite";

export type ParsedQrInvite = {
  raw: string;
  wsUrl: string;
  roomCode: string;
};

export type QrScanErrorCode =
  | "unsupported"
  | "permission_denied"
  | "camera_unavailable"
  | "invalid_qr";

export type QrScannerSession = {
  stop: () => void;
};

type ImageDataLike = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

const SCAN_INTERVAL_MS = 180;
const INVALID_QR_DEBOUNCE_MS = 1500;
const MAX_FRAME_WIDTH = 960;

/** Разбирает то же форматирование, что создаёт buildLanInviteUrl и TavernQrCode. */
export function parseQrInvitePayload(raw: string): ParsedQrInvite | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const invite = parseLanInvite(trimmed);
  if (!invite?.roomCode) return null;

  let endpoint = invite.endpoint;
  if (!endpoint && /^wss?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      url.search = "";
      url.hash = "";
      endpoint = url.toString().replace(/\/+$/, "");
    } catch {
      return null;
    }
  }

  if (!endpoint) return null;
  const wsUrl = normalizeWsEndpoint(endpoint);
  if (!/^wss?:\/\/.+/i.test(wsUrl)) return null;

  return { raw: trimmed, wsUrl, roomCode: invite.roomCode };
}

export function decodeQrFromImageData(imageData: ImageDataLike): string | null {
  const { data, width, height } = imageData;
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return null;

  return (
    jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ??
    jsQR(data, width, height, { inversionAttempts: "attemptBoth" })?.data ??
    null
  );
}

export function isCameraScanSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

function getBarcodeDetector(): BarcodeDetectorLike | null {
  const candidate = (globalThis as unknown as Record<string, unknown>).BarcodeDetector;
  if (typeof candidate !== "function") return null;
  try {
    return new (candidate as BarcodeDetectorCtor)({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

function mapCameraError(error: unknown): QrScanErrorCode {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name ?? "")
      : "";
  return name === "NotAllowedError" || name === "PermissionDeniedError"
    ? "permission_denied"
    : "camera_unavailable";
}

function cameraErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function createFrameCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  return document.createElement("canvas");
}

export async function startCameraQrScan(options: {
  video: HTMLVideoElement;
  onInvite: (invite: ParsedQrInvite) => void;
  onInvalidQr?: (raw: string) => void;
  onError: (code: QrScanErrorCode, message: string) => void;
}): Promise<QrScannerSession> {
  const { video, onInvite, onInvalidQr, onError } = options;
  const noop: QrScannerSession = { stop: () => {} };

  if (!isCameraScanSupported()) {
    onError("unsupported", "getUserMedia is not available in this WebView");
    return noop;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch (error) {
    onError(mapCameraError(error), cameraErrorMessage(error));
    return noop;
  }

  const releaseStream = () => {
    for (const track of stream.getTracks()) track.stop();
  };

  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  try {
    await video.play();
  } catch (error) {
    releaseStream();
    video.srcObject = null;
    onError("camera_unavailable", cameraErrorMessage(error));
    return noop;
  }

  const detector = getBarcodeDetector();
  let canvas: HTMLCanvasElement | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let lastInvalidRaw = "";
  let lastInvalidAt = 0;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    releaseStream();
    video.srcObject = null;
  };

  const decodeFrame = async (): Promise<string | null> => {
    if (video.readyState < 2) return null;

    if (detector) {
      try {
        const matches = await detector.detect(video);
        const raw = matches.find((match) => Boolean(match.rawValue))?.rawValue;
        if (raw) return raw;
      } catch {
        // Декодер WebView может отсутствовать на части устройств: используем jsQR.
      }
    }

    const sourceWidth = video.videoWidth || video.clientWidth;
    const sourceHeight = video.videoHeight || video.clientHeight;
    if (sourceWidth <= 0 || sourceHeight <= 0) return null;

    const scale = Math.min(1, MAX_FRAME_WIDTH / sourceWidth);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    if (!canvas) canvas = createFrameCanvas();
    if (!canvas) return null;
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(video, 0, 0, width, height);
    try {
      const frame = context.getImageData(0, 0, width, height);
      return decodeQrFromImageData(frame);
    } catch {
      return null;
    }
  };

  const tick = async () => {
    if (stopped) return;
    try {
      const raw = await decodeFrame();
      if (raw) {
        const invite = parseQrInvitePayload(raw);
        if (invite) {
          stop();
          onInvite(invite);
          return;
        }
        const now = Date.now();
        if (
          onInvalidQr &&
          (raw !== lastInvalidRaw || now - lastInvalidAt >= INVALID_QR_DEBOUNCE_MS)
        ) {
          lastInvalidRaw = raw;
          lastInvalidAt = now;
          onInvalidQr(raw);
        }
      }
    } catch (error) {
      onError("camera_unavailable", cameraErrorMessage(error));
      stop();
      return;
    }
    if (!stopped) timer = setTimeout(tick, SCAN_INTERVAL_MS);
  };

  timer = setTimeout(tick, SCAN_INTERVAL_MS);
  return { stop };
}
