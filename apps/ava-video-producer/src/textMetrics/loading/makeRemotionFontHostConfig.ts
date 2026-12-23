import { staticFile } from "remotion";
import type { FontHostConfig } from "./fontReadiness.types";

/**
 * Builds the `FontHostConfig` for a Remotion headless render entry, resolving
 * staged public font files through `staticFile` with explicit legacy-font and
 * product-CSS readiness policies.
 */
export function makeRemotionFontHostConfig(
  options: Readonly<{
    loadBundledLegacyFonts: boolean;
    waitForProductFonts?: boolean;
  }>,
): FontHostConfig {
  return {
    mode: "remotion",
    urlForAsset: (asset) => {
      return staticFile(asset.publicPath);
    },
    loadBundledLegacyFonts: options.loadBundledLegacyFonts,
    waitForProductFonts: options.waitForProductFonts,
  };
}
