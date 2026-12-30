import { toRgba } from "@mantine/core";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";

/** A text of one frame and how far it stands out from what is under it. */
export type WordContrast = {
  label: string;
  fontSize: number;
  left: number;
  top: number;
  contrast: number;
};

type Paint = { fill?: string; fillOpacity?: number; opacity?: number };

/** One color painted over another, without letting anything through. */
function _getPaintedOver({
  paint: { fill = "none", fillOpacity = 1, opacity = 1 },
  behind,
}: Readonly<{ paint: Paint; behind: string }>): string {
  if (fill === "none") {
    return behind;
  }
  const [ink, ground] = [toRgba(fill), toRgba(behind)];
  const alpha = ink.a * fillOpacity * opacity;
  const [r, g, b] = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(alpha * ink[channel] + (1 - alpha) * ground[channel]);
  });
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * How far each text of a frame stands out from the cards painted under it,
 * from 1 to 21. Use it to check that words stay readable on their own card,
 * for example in a theme with light cards on a dark stage.
 */
export function getWordContrastsFromMarkup({
  markup,
  ground,
}: Readonly<{ markup: string; ground: string }>): WordContrast[] {
  const { texts, rects } = getDrawnStockPaintFromMarkup(markup);
  return texts.map((text) => {
    const { left, top, right, bottom } = getLetterBoxFromDrawnText(text);
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    const behind = rects
      .filter((rect) => {
        const isUnder =
          rect.left <= x &&
          rect.right >= x &&
          rect.top <= y &&
          rect.bottom >= y;
        return isUnder && rect.paintIndex < text.paintIndex;
      })
      .sort((one, other) => {
        return one.paintIndex - other.paintIndex;
      })
      .reduce((color, paint) => {
        return _getPaintedOver({ paint, behind: color });
      }, ground);
    const { opacity = 1, fillOpacity = 1 } = text.lines[0] ?? {};
    return {
      label: text.label,
      fontSize: text.fontSize,
      left,
      top,
      contrast: getPaintedContrast({
        fill: text.lines[0]?.fill ?? "none",
        opacity: opacity * fillOpacity,
        ground: behind,
      }),
    };
  });
}

/** The contrast from which text is readable, and from which large text is. */
const READABLE = { usual: 4.5, large: 3 };
const LARGE_SIZE = 24;

/** The texts of a frame that are too faint to read on their own card. */
export function listFaintWords(
  frame: Parameters<typeof getWordContrastsFromMarkup>[0],
): WordContrast[] {
  return getWordContrastsFromMarkup(frame).filter(({ contrast, fontSize }) => {
    const least = fontSize >= LARGE_SIZE ? READABLE.large : READABLE.usual;
    return contrast < least;
  });
}
