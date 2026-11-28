import castleHeaderUrl from "./castle-header.webp";
import woodBgTileUrl from "./wood-bg-tile.webp";
import logoLockupUrl from "./logo-lockup.png";
import parchmentSliceUrl from "./parchment-slice.png";
import buttonBurgundySliceUrl from "./button-burgundy-slice.png";

export {
  castleHeaderUrl,
  woodBgTileUrl,
  logoLockupUrl,
  parchmentSliceUrl,
  buttonBurgundySliceUrl,
};

export interface BorderImageSliceInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TavernAssetMeta {
  width: number;
  height: number;
  borderImageSlice?: BorderImageSliceInsets;
  borderImageSliceCss?: string;
}

export const TAVERN_ASSETS_META = {
  castleHeader: {
    width: 960,
    height: 717,
  },
  woodBgTile: {
    width: 512,
    height: 512,
  },
  logoLockup: {
    width: 900,
    height: 339,
  },
  parchmentSlice: {
    width: 640,
    height: 462,
    borderImageSlice: { top: 52, right: 52, bottom: 52, left: 52 },
    borderImageSliceCss: "52 fill",
  },
  buttonBurgundySlice: {
    width: 760,
    height: 168,
    borderImageSlice: { top: 46, right: 64, bottom: 46, left: 64 },
    borderImageSliceCss: "46 64 46 64 fill",
  },
} as const satisfies Record<string, TavernAssetMeta>;
