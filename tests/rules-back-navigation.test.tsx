// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../src/App";
import { dispatchNativeBack } from "../src/net";
import { startCameraQrScan, type QrScannerSession } from "../src/net/qrScanner";
import { action } from "../src/model/reducer";
import { RULE_SECTIONS } from "../src/model/rulesCatalog";
import { createInitialState } from "../src/model/state";
import { store } from "../src/store/store";

const stopMock = vi.fn();

vi.mock("../src/net/qrScanner", async () => {
  const actual = await vi.importActual<typeof import("../src/net/qrScanner")>(
    "../src/net/qrScanner",
  );
  return {
    ...actual,
    startCameraQrScan: vi.fn(async (): Promise<QrScannerSession> => ({ stop: stopMock })),
  };
});

describe("системная кнопка «Назад» в Справочнике и QR-сканере", () => {
  beforeEach(() => {
    window.localStorage.clear();
    store.replaceState(createInitialState());
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    cleanup();
  });

  it("из раздела возвращает к 5 разделам, второй раз закрывает Справочник", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Расы/ }));
    expect(screen.queryByRole("list", { name: "Разделы справочника" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Человек" })).toBeTruthy();

    act(() => dispatchNativeBack());

    expect(store.getState().screen).toBe("rules");
    expect(screen.getByRole("list", { name: "Разделы справочника" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Человек" })).toBeNull();
    for (const section of RULE_SECTIONS) {
      expect(screen.getByRole("button", { name: new RegExp(section.title) })).toBeTruthy();
    }

    act(() => dispatchNativeBack());

    expect(store.getState().screen).toBe("home");
    expect(screen.queryByRole("list", { name: "Разделы справочника" })).toBeNull();
  });

  it("во время партии возвращает к 5 разделам, затем на стол", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.startParty());
    store.dispatch(action.go("rules"));
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Классы/ }));
    expect(screen.getByRole("heading", { name: "Воин" })).toBeTruthy();

    act(() => dispatchNativeBack());
    expect(store.getState().screen).toBe("rules");
    expect(screen.getByRole("list", { name: "Разделы справочника" })).toBeTruthy();

    act(() => dispatchNativeBack());
    expect(store.getState().screen).toBe("admin");
  });

  it("шапка и системная кнопка одинаково сбрасывают поиск перед возвратом", () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("rules"));
    render(<App />);

    const search = screen.getByLabelText("Поиск по справочнику");
    fireEvent.change(search, { target: { value: "Воин" } });
    expect(store.getState().rulesQuery).toBe("Воин");

    act(() => dispatchNativeBack());
    expect(store.getState().rulesQuery).toBe("");
    expect(store.getState().screen).toBe("rules");

    fireEvent.change(search, { target: { value: "Человек" } });
    fireEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(store.getState().rulesQuery).toBe("");
    expect(store.getState().screen).toBe("rules");
  });

  it("системная «Назад» закрывает QR-сканер, не уводя с JoinScreen", async () => {
    store.dispatch(action.createRoom("Гимли"));
    store.dispatch(action.go("join"));
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Сканировать QR-код" }));
    expect(screen.getByRole("dialog", { name: "Сканирование QR-кода" })).toBeTruthy();
    await waitFor(() => expect(startCameraQrScan).toHaveBeenCalled());

    act(() => dispatchNativeBack());

    expect(screen.queryByRole("dialog", { name: "Сканирование QR-кода" })).toBeNull();
    expect(store.getState().screen).toBe("join");
    expect(stopMock).toHaveBeenCalled();
  });
});
