import { propEq } from "@avandar/utils";
import {
  compareFontAssets,
  makeAssetFromBundledFont,
  makeAssetFromCuratedInstance,
} from "../../VideoThemeHashes/typographyAssetHelpers";
import { CuratedFontInstances } from "../CuratedFontInstances";
import { VideoFonts } from "../VideoFonts";
import type { FontAssetDependency } from "../../typographyDependencies.types";

const FONT_SET_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  [
    ...CuratedFontInstances.all.map((instance) => {
      return makeAssetFromCuratedInstance(instance);
    }),
    ...VideoFonts.listBundledVideoFonts().map((font) => {
      return makeAssetFromBundledFont({ fontId: font.id, font });
    }),
  ].sort(compareFontAssets),
);

const CURATED_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  FONT_SET_ASSETS.filter(propEq("source", "curated")),
);

/**
 * The font files the producer ships, loads, stages and hashes: one entry per
 * curated manifest instance and one per bundled legacy face, each with the
 * digest compiled into the bundle. Every host loads every curated instance,
 * so adding a family to the manifest adds it everywhere with no other change.
 */
export const VideoFontSet = {
  /** Every shipped font file, sorted, frozen and stable in identity. */
  assets: FONT_SET_ASSETS,
  /**
   * The entries one host loads: all of them, or the curated ones only when
   * the host keeps legacy Figtree unloaded. The same array every call.
   */
  getHostAssets: (
    loadBundledLegacyFonts: boolean,
  ): readonly FontAssetDependency[] => {
    return loadBundledLegacyFonts ? FONT_SET_ASSETS : CURATED_ASSETS;
  },
};
