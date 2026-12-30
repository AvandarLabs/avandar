import { registerRoot } from "remotion";
import "./theme.css";
// Evaluated before the root's storyboard modules so the product stylesheet
// keeps its place in the cascade, directly after the theme.
import "./avandar/AvandarScene/AvandarScene";
import { Root } from "./avandar/Root";
import { FontHostProvider } from "./textMetrics/loading/FontHostProvider";
import { makeRemotionFontHostConfig } from "./textMetrics/loading/makeRemotionFontHostConfig";
import type { ReactNode } from "react";

// Dedicated product renders preserve classic's legacy caption host behavior
// while loading curated generic fonts and awaiting product CSS separately.
const PRODUCT_FONT_HOST = makeRemotionFontHostConfig({
  loadBundledLegacyFonts: false,
  waitForProductFonts: true,
});

function _ProductRenderRoot(): ReactNode {
  return (
    <FontHostProvider config={PRODUCT_FONT_HOST}>
      <Root />
    </FontHostProvider>
  );
}

registerRoot(_ProductRenderRoot);
