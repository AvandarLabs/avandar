import { createElement, type ReactNode } from "react";
import { registerRoot } from "remotion";
import { RemotionRoot } from "./Root/Root";
import { FontHostProvider } from "./textMetrics/loading/FontHostProvider";
import { makeRemotionFontHostConfig } from "./textMetrics/loading/makeRemotionFontHostConfig";

const MAIN_FONT_HOST = makeRemotionFontHostConfig({
  loadBundledLegacyFonts: true,
});

function _MainRenderRoot(): ReactNode {
  return createElement(FontHostProvider, {
    config: MAIN_FONT_HOST,
    children: createElement(RemotionRoot),
  });
}

registerRoot(_MainRenderRoot);
