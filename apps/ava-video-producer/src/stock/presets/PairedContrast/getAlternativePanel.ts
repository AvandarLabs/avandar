import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** Panel geometry shared by AlternativePanel and ContrastRow. */
export function getAlternativePanel(
  index: number,
  radius: number,
): StockTextRectangle & { rx: number } {
  return { x: 48 + index * 512, y: 146, width: 352, height: 408, rx: radius };
}

/** Gives AlternativePanel and ContrastRow the same stroke and corner bounds. */
export function getAlternativePanelContainer(
  panel: ReturnType<typeof getAlternativePanel>,
  rise = 0,
): TextFitContainer {
  return {
    left: panel.x,
    top: panel.y - rise,
    width: panel.width,
    height: panel.height,
    radius: panel.rx,
    stroke: 0.5,
  };
}
