import { createContext } from "react";
import type { FontHostConfig } from "./fontReadiness.types";

const DEFAULT_FONT_HOST_CONFIG: Readonly<FontHostConfig> = {
  mode: "browser",
  urlForAsset: (asset) => {
    return `/${asset.publicPath}`;
  },
  loadBundledLegacyFonts: true,
};

/**
 * Active font-host configuration installed by each render root or browser
 * gallery host. Read by `useDocumentFontReadiness` to choose Remotion
 * `delayRender` gating versus browser readiness state and URL mapping.
 */
export const FontHostContext = createContext<Readonly<FontHostConfig>>(
  DEFAULT_FONT_HOST_CONFIG,
);
