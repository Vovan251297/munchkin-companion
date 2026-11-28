// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  PlayIcon,
  WifiIcon,
  ScrollIcon,
  BookIcon,
  GearIcon,
  BackArrowIcon,
  QrCodeIcon,
  CopyIcon,
  CrownIcon,
  TrashIcon,
  GoldDivider,
  type TavernIconProps,
} from "../src/components/tavern/icons";
import type { ComponentType } from "react";

const MENU_ICONS: Array<{ name: string; Component: ComponentType<TavernIconProps> }> = [
  { name: "PlayIcon", Component: PlayIcon },
  { name: "WifiIcon", Component: WifiIcon },
  { name: "ScrollIcon", Component: ScrollIcon },
  { name: "BookIcon", Component: BookIcon },
  { name: "GearIcon", Component: GearIcon },
  { name: "BackArrowIcon", Component: BackArrowIcon },
  { name: "QrCodeIcon", Component: QrCodeIcon },
  { name: "CopyIcon", Component: CopyIcon },
  { name: "CrownIcon", Component: CrownIcon },
  { name: "TrashIcon", Component: TrashIcon },
];

describe("tavern SVG icons & GoldDivider", () => {
  it.each(MENU_ICONS)(
    "$name рендерится как <svg> и скрыт от скринридера без title",
    ({ Component }) => {
      const { container } = render(<Component />);
      const svg = container.querySelector("svg");
      expect(svg).toBeInTheDocument();
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("focusable", "false");
      expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
      expect(svg).toHaveAttribute("width", "24");
      expect(svg).toHaveAttribute("height", "24");
    },
  );

  it.each(MENU_ICONS)(
    "$name с title получает role='img' и aria-label",
    ({ name, Component }) => {
      render(<Component title={name} />);
      const svg = screen.getByRole("img", { name });
      expect(svg.tagName.toLowerCase()).toBe("svg");
      expect(svg).not.toHaveAttribute("aria-hidden");
    },
  );

  it.each(MENU_ICONS)(
    "$name корректно задаёт width и height из пропса size",
    ({ Component }) => {
      const { container } = render(<Component size={28} className="custom-icon" />);
      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("width", "28");
      expect(svg).toHaveAttribute("height", "28");
      expect(svg).toHaveClass("custom-icon");
    },
  );

  it("GoldDivider рендерится как <svg> с aria-hidden='true'", () => {
    const { container } = render(<GoldDivider className="divider-test" />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("divider-test");
  });
});
