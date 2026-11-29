import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { buildLanInviteUrl } from "../src/net/lanInvite";
import {
  decodeQrFromImageData,
  isCameraScanSupported,
  parseQrInvitePayload,
} from "../src/net/qrScanner";

function renderQrBitmap(value: string): Uint8ClampedArray {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const margin = 4;
  const scale = 6;
  const modules = qr.modules.size;
  const side = (modules + margin * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4);

  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = 255;
    data[offset + 1] = 255;
    data[offset + 2] = 255;
    data[offset + 3] = 255;
  }

  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      const x0 = (col + margin) * scale;
      const y0 = (row + margin) * scale;
      for (let y = y0; y < y0 + scale; y += 1) {
        for (let x = x0; x < x0 + scale; x += 1) {
          const offset = (y * side + x) * 4;
          data[offset] = 32;
          data[offset + 1] = 24;
          data[offset + 2] = 18;
          data[offset + 3] = 255;
        }
      }
    }
  }

  return data;
}

function bitmapSide(data: Uint8ClampedArray): number {
  return Math.sqrt(data.length / 4);
}

describe("parseQrInvitePayload", () => {
  it("разбирает приглашение, сгенерированное buildLanInviteUrl", () => {
    const inviteUrl = buildLanInviteUrl({
      endpoint: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });
    expect(inviteUrl).toContain("munchkin-lan://");

    expect(parseQrInvitePayload(`  ${inviteUrl}  `)).toEqual({
      raw: inviteUrl,
      wsUrl: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });
  });

  it("разбирает прямой ws-адрес с кодом комнаты и веб-вариант ссылки", () => {
    expect(parseQrInvitePayload("ws://192.168.1.10:8787?room=ABC123")).toEqual({
      raw: "ws://192.168.1.10:8787?room=ABC123",
      wsUrl: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });

    const webInvite = "https://example.com/?lan=ws%3A%2F%2F192.168.1.10%3A8787&room=ABC123";
    expect(parseQrInvitePayload(webInvite)).toEqual({
      raw: webInvite,
      wsUrl: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });
  });

  it("отвергает посторонние и неполные ссылки", () => {
    expect(parseQrInvitePayload("https://example.com")).toBeNull();
    expect(parseQrInvitePayload("")).toBeNull();
    expect(parseQrInvitePayload("   ")).toBeNull();
    expect(parseQrInvitePayload("munchkin-lan://join?lan=ws://192.168.1.10:8787")).toBeNull();
    expect(parseQrInvitePayload("munchkin-lan://join?room=ABC123")).toBeNull();
    expect(parseQrInvitePayload("ws://192.168.1.10:8787")).toBeNull();
  });
});

describe("decodeQrFromImageData", () => {
  it("возвращает null на пустом белом буфере", () => {
    const side = 64;
    const white = new Uint8ClampedArray(side * side * 4);
    white.fill(255);
    expect(decodeQrFromImageData({ data: white, width: side, height: side })).toBeNull();
  });

  it("декодирует настоящий растровый QR и разбирает из него приглашение", () => {
    const inviteUrl = buildLanInviteUrl({
      endpoint: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });
    const data = renderQrBitmap(inviteUrl);
    const side = bitmapSide(data);

    const decoded = decodeQrFromImageData({ data, width: side, height: side });
    expect(decoded).toBe(inviteUrl);
    expect(parseQrInvitePayload(decoded ?? "")).toEqual({
      raw: inviteUrl,
      wsUrl: "ws://192.168.1.10:8787",
      roomCode: "ABC123",
    });
  });
});

describe("isCameraScanSupported", () => {
  it("безопасно возвращает boolean в тестовой среде", () => {
    const supported = isCameraScanSupported();
    expect(typeof supported).toBe("boolean");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      expect(supported).toBe(false);
    }
  });
});
