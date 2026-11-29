// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { JoinScreen } from "../src/screens/JoinScreen";
import { LanProvider } from "../src/net";
import { action } from "../src/model/reducer";
import { store } from "../src/store/store";
import type { ParsedQrInvite, QrScanErrorCode, QrScannerSession } from "../src/net/qrScanner";

type ScanCall = {
  video: HTMLVideoElement;
  onInvite: (invite: ParsedQrInvite) => void;
  onInvalidQr?: (raw: string) => void;
  onError: (code: QrScanErrorCode, message: string) => void;
};

const stopMock = vi.fn();
let lastScanCall: ScanCall | null = null;

vi.mock("../src/net/qrScanner", async () => {
  const actual = await vi.importActual<typeof import("../src/net/qrScanner")>(
    "../src/net/qrScanner",
  );
  return {
    ...actual,
    startCameraQrScan: vi.fn(async (options: ScanCall): Promise<QrScannerSession> => {
      lastScanCall = options;
      return { stop: stopMock };
    }),
  };
});

describe("JoinScreen QR scanner UI (v0.4.1)", () => {
  beforeEach(() => {
    localStorage.clear();
    stopMock.mockReset();
    lastScanCall = null;
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("join"));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders 'Сканировать QR-код' button and opens scanner modal", async () => {
    render(<JoinScreen />);

    const scanBtn = screen.getByRole("button", { name: "Сканировать QR-код" });
    expect(scanBtn).toBeTruthy();

    fireEvent.click(scanBtn);
    expect(screen.getByRole("dialog", { name: "Сканирование QR-кода" })).toBeTruthy();
    await waitFor(() => expect(lastScanCall).not.toBeNull());
  });

  it("fills fields and immediately connects when name is already filled", async () => {
    const urls: string[] = [];
    class MockWebSocket {
      static OPEN = 1;
      readyState = 1;
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      constructor(url: string) {
        urls.push(url);
      }
      addEventListener() {}
      removeEventListener() {}
      send() {}
      close() {}
    }
    vi.stubGlobal("WebSocket", MockWebSocket as unknown as typeof WebSocket);

    render(
      <LanProvider>
        <JoinScreen />
      </LanProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Сканировать QR-код" }));
    await waitFor(() => expect(lastScanCall).not.toBeNull());

    act(() => {
      lastScanCall?.onInvite({
        raw: "munchkin-lan://?lan=ws://192.168.1.42:8787&room=7F3K9",
        wsUrl: "ws://192.168.1.42:8787",
        roomCode: "7F3K9",
      });
    });

    expect(screen.queryByRole("dialog", { name: "Сканирование QR-кода" })).toBeNull();
    expect(screen.getByLabelText("Код комнаты")).toHaveValue("7F3K9");
    expect(screen.getByLabelText("Адрес хоста (необязательно для офлайн)")).toHaveValue(
      "ws://192.168.1.42:8787",
    );
    expect(urls).toEqual(["ws://192.168.1.42:8787?role=client&room=7F3K9"]);
  });

  it("fills fields and waits for player name when name is empty", async () => {
    render(<JoinScreen />);

    fireEvent.change(screen.getByLabelText("Имя в партии"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Сканировать QR-код" }));
    await waitFor(() => expect(lastScanCall).not.toBeNull());

    act(() => {
      lastScanCall?.onInvite({
        raw: "munchkin-lan://?lan=ws://192.168.1.50:8787&room=AB12C",
        wsUrl: "ws://192.168.1.50:8787",
        roomCode: "AB12C",
      });
    });

    expect(screen.queryByRole("dialog", { name: "Сканирование QR-кода" })).toBeNull();
    expect(screen.getByLabelText("Код комнаты")).toHaveValue("AB12C");
    expect(screen.getByLabelText("Адрес хоста (необязательно для офлайн)")).toHaveValue(
      "ws://192.168.1.50:8787",
    );
    expect(
      screen.getByText("QR-код распознан — введите имя и нажмите «Подключиться»"),
    ).toBeTruthy();
    expect(store.getState().screen).toBe("join");
  });

  it("shows Russian error on permission_denied, warns on invalid QR, and stops camera on close", async () => {
    render(<JoinScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Сканировать QR-код" }));
    await waitFor(() => expect(lastScanCall).not.toBeNull());

    act(() => {
      lastScanCall?.onInvalidQr?.("https://example.com");
    });
    expect(screen.getByText("Это не QR-код комнаты Манчкин")).toBeTruthy();

    act(() => {
      lastScanCall?.onError("permission_denied", "Denied");
    });
    expect(
      screen.getByText(
        "Нет доступа к камере. Разрешите доступ в настройках Android или введите адрес вручную.",
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(stopMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog", { name: "Сканирование QR-кода" })).toBeNull();
  });
});
