import { prop } from "@avandar/utils";
import {
  SvgPaintAssertions,
  type SvgPaintEnvelope,
} from "../SvgPaintAssertions/SvgPaintAssertions";

/** One visible text element: the union of its painted lines. */
export type DrawnText = {
  label: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  paintIndex: number;
};

/** The visible text elements and rectangles of one drawn stock frame. */
export type DrawnStockPaint = {
  texts: DrawnText[];
  rects: SvgPaintEnvelope[];
};

const ROOT_VIEWPORT_ATTRIBUTES = /\s(viewBox|x|y|width|height|style)="[^"]*"/g;

function _getMarkupWithoutRootViewport(markup: string): string {
  return markup.replace(/<svg\b[^>]*>/, (tag) => {
    return tag.replace(ROOT_VIEWPORT_ATTRIBUTES, "");
  });
}

function _getDrawnTextFromLines(lines: readonly SvgPaintEnvelope[]): DrawnText {
  return {
    label:
      lines[0].ariaLabel ??
      lines
        .map((line) => {
          return line.text ?? "";
        })
        .join(""),
    left: Math.min(...lines.map(prop("left"))),
    right: Math.max(...lines.map(prop("right"))),
    top: Math.min(...lines.map(prop("top"))),
    bottom: Math.max(...lines.map(prop("bottom"))),
    paintIndex: lines[0].paintIndex,
  };
}

/**
 * Groups one drawn stock frame's visible paint into text elements and
 * rectangles, in canvas units. A stock frame's root `<svg>` maps its viewBox
 * one to one onto the 960 by 600 canvas, so only that first tag's viewport
 * attributes are dropped before measuring. A nested `<svg>` keeps its own and
 * is refused as an unsupported viewport. Paint at opacity 0 is left out.
 */
export function getDrawnStockPaintFromMarkup(markup: string): DrawnStockPaint {
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    _getMarkupWithoutRootViewport(markup),
  );
  const linesByText = paint.reduce((groups, envelope, index) => {
    if (envelope.kind !== "text") {
      return groups;
    }
    const key = envelope.textElementId ?? -index - 1;
    return groups.set(key, [...(groups.get(key) ?? []), envelope]);
  }, new Map<number, SvgPaintEnvelope[]>());
  return {
    texts: [...linesByText.values()].map(_getDrawnTextFromLines),
    rects: paint.filter((envelope) => {
      return envelope.kind === "rect";
    }),
  };
}
