import { registerRoot } from "remotion";
import { StockCompositions } from "./stock/StockCompositions";
import { FontHostProvider } from "./textMetrics/loading/FontHostProvider";
import { makeRemotionFontHostConfig } from "./textMetrics/loading/makeRemotionFontHostConfig";
import type { ReactNode } from "react";

const STOCK_FONT_HOST = makeRemotionFontHostConfig({
  loadBundledLegacyFonts: true,
});

function _StockRenderRoot(): ReactNode {
  return (
    <FontHostProvider config={STOCK_FONT_HOST}>
      <StockCompositions />
    </FontHostProvider>
  );
}

registerRoot(_StockRenderRoot);
