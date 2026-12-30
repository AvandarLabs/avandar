import {
  AXIS_TICK_CHAR_WIDTH_RATIO,
  AXIS_TICK_FONT_SIZE,
} from "@/lib/ui/viz/ChartConstants";

let canvasContext: { value: CanvasRenderingContext2D | undefined } | undefined;

function _getCanvasContext(): CanvasRenderingContext2D | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  if (canvasContext === undefined) {
    canvasContext = {
      value: document.createElement("canvas").getContext("2d") ?? undefined,
    };
  }
  return canvasContext.value;
}

/**
 * The width in px of one line of axis label text in the given font, so a
 * chart can decide how its labels fit before drawing them. Estimates it from
 * the text length where there is no canvas, such as in unit tests.
 */
export function measureLabelWidth({
  text,
  font,
}: Readonly<{ text: string; font: string }>): number {
  const context = _getCanvasContext();
  if (context === undefined) {
    return text.length * AXIS_TICK_FONT_SIZE * AXIS_TICK_CHAR_WIDTH_RATIO;
  }
  context.font = font;
  return context.measureText(text).width;
}
