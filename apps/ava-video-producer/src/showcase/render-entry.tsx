import { registerRoot } from "remotion";
import "./player.css";
import "../theme.css";
import { FontHostProvider } from "../textMetrics/loading/FontHostProvider";
import { makeRemotionFontHostConfig } from "../textMetrics/loading/makeRemotionFontHostConfig";
import { Root } from "./Root";
import type { ReactNode } from "react";

const SHOWCASE_FONT_HOST = makeRemotionFontHostConfig({
  loadBundledLegacyFonts: true,
  waitForProductFonts: true,
});

function _ShowcaseRenderRoot(): ReactNode {
  return (
    <FontHostProvider config={SHOWCASE_FONT_HOST}>
      <Root />
    </FontHostProvider>
  );
}

registerRoot(_ShowcaseRenderRoot);
