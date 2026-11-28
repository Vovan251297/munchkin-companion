// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  buildLanInviteUrl,
  clearPendingInvite,
  getDefaultLanEndpoint,
  getPendingInvite,
  normalizeWsEndpoint,
  parseLanInvite,
  setPendingInvite,
} from "../src/net/lanInvite";
import { TavernQrCode } from "../src/components/tavern";

afterEach(() => {
  cleanup();
  clearPendingInvite();
});

describe("lanInvite helpers & TavernQrCode", () => {
  it("normalizes ws/wss endpoints and builds default endpoint", () => {
    expect(normalizeWsEndpoint("  192.168.1.42:8787/  ")).toBe("ws://192.168.1.42:8787");
    expect(normalizeWsEndpoint("http://192.168.1.42:8787/")).toBe("ws://192.168.1.42:8787");
    expect(normalizeWsEndpoint("https://example.local:8787/")).toBe("wss://example.local:8787");
    expect(normalizeWsEndpoint("ws://127.0.0.1:8787///")).toBe("ws://127.0.0.1:8787");
    expect(normalizeWsEndpoint("   ")).toBe("");

    expect(getDefaultLanEndpoint({ hostname: "192.168.0.10" })).toBe("ws://192.168.0.10:8787");
    expect(getDefaultLanEndpoint({})).toBe("ws://127.0.0.1:8787");
  });

  it("builds and parses LAN invite URLs, query strings, and raw addresses", () => {
    const url = buildLanInviteUrl({
      endpoint: "192.168.1.42:8787",
      roomCode: "7f3k9",
      origin: "http://192.168.1.42:5173/",
    });
    expect(url).toBe(
      "http://192.168.1.42:5173/?lan=ws%3A%2F%2F192.168.1.42%3A8787&room=7F3K9",
    );
    expect(parseLanInvite(url)).toEqual({
      endpoint: "ws://192.168.1.42:8787",
      roomCode: "7F3K9",
    });

    const fallback = buildLanInviteUrl({
      endpoint: "ws://192.168.1.42:8787",
      roomCode: "AB12C",
    });
    expect(fallback).toBe(
      "munchkin-lan://join?lan=ws%3A%2F%2F192.168.1.42%3A8787&room=AB12C",
    );
    expect(parseLanInvite(fallback)).toEqual({
      endpoint: "ws://192.168.1.42:8787",
      roomCode: "AB12C",
    });

    expect(parseLanInvite("?lan=192.168.1.5:8787&room=xyz12")).toEqual({
      endpoint: "ws://192.168.1.5:8787",
      roomCode: "XYZ12",
    });
    expect(parseLanInvite("ws://192.168.1.5:8787")).toEqual({
      endpoint: "ws://192.168.1.5:8787",
    });
    expect(parseLanInvite("192.168.1.5:8787")).toEqual({
      endpoint: "ws://192.168.1.5:8787",
    });

    expect(parseLanInvite("")).toBeNull();
    expect(parseLanInvite("просто текст")).toBeNull();
    expect(parseLanInvite("http://")).toBeNull();
  });

  it("keeps the last native deep-link invite in memory for JoinScreen", () => {
    expect(getPendingInvite()).toBeNull();

    const deepLink = buildLanInviteUrl({
      endpoint: "192.168.43.1:8787",
      roomCode: "q9w2e",
    });
    expect(deepLink).toBe(
      "munchkin-lan://join?lan=ws%3A%2F%2F192.168.43.1%3A8787&room=Q9W2E",
    );

    setPendingInvite(deepLink);
    expect(getPendingInvite()).toEqual({
      endpoint: "ws://192.168.43.1:8787",
      roomCode: "Q9W2E",
    });

    // getPendingInvite возвращает копию: JoinScreen не может испортить буфер.
    const copy = getPendingInvite()!;
    copy.roomCode = "MUTATED";
    expect(getPendingInvite()?.roomCode).toBe("Q9W2E");

    setPendingInvite(null);
    expect(getPendingInvite()).toBeNull();
    setPendingInvite(deepLink);
    clearPendingInvite();
    expect(getPendingInvite()).toBeNull();
  });

  it("renders TavernQrCode as crisp SVG with quiet zone and tavern colors", () => {
    render(
      createElement(TavernQrCode, {
        value: "http://192.168.1.42:5173/?lan=ws%3A%2F%2F192.168.1.42%3A8787&room=7F3K9",
        size: 184,
        label: "QR-код комнаты",
      }),
    );

    const svg = screen.getByRole("img", { name: "QR-код комнаты" });
    expect(svg.tagName.toLowerCase()).toBe("svg");
    const bg = svg.querySelector("rect");
    const path = svg.querySelector("path");
    expect(bg?.getAttribute("fill")).toBe("#F5E9D3");
    expect(path?.getAttribute("fill")).toBe("#341D19");
    expect(path?.getAttribute("d")?.length).toBeGreaterThan(20);
  });
});
