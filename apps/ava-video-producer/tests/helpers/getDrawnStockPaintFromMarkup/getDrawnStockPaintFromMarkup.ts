import { propEq } from "@avandar/utils";
import { cacheByMarkup } from "../cacheByMarkup/cacheByMarkup";
import {
  SvgPaintAssertions,
  type SvgPaintEnvelope,
} from "../SvgPaintAssertions/SvgPaintAssertions";
import {
  SvgTextEnvelopes,
  type SvgTextElementEnvelope,
} from "../SvgPaintAssertions/SvgTextEnvelopes";

/** One visible text element: the union of its painted lines. */
export type DrawnText = SvgTextElementEnvelope & {
  /** The element's `aria-label`, or its joined line text without one. */
  label: string;
};

/** The visible text elements and rectangles of one drawn stock frame. */
export type DrawnStockPaint = {
  texts: DrawnText[];
  rects: SvgPaintEnvelope[];
};

const ROOT_VIEWPORT_ATTRIBUTES = /\s(viewBox|x|y|width|height|style)="[^"]*"/g;

function _getMarkupWithoutRootViewport(markup: string): string {
  // A stock frame's root `<svg>` maps its viewBox one to one onto the 960 by
  // 600 canvas, so only that first tag's viewport attributes can be dropped.
  return markup.replace(/<svg\b[^>]*>/, (tag) => {
    return tag.replace(ROOT_VIEWPORT_ATTRIBUTES, "");
  });
}

function _readDrawnStockPaint(markup: string): DrawnStockPaint {
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    _getMarkupWithoutRootViewport(markup),
  );
  const lines = paint.filter(propEq("kind", "text"));
  return {
    texts: SvgTextEnvelopes.getTextElementEnvelopesFromLines(lines).map(
      (element) => {
        return { ...element, label: element.ariaLabel ?? element.text };
      },
    ),
    rects: paint.filter(propEq("kind", "rect")),
  };
}

/**
 * Groups one drawn stock frame's visible paint into text elements and
 * rectangles, in canvas units. Use it in tests that compare painted text
 * with the shape drawn around it, for example to check that a label stays
 * inside its box. Paint at opacity 0 is left out, and a nested `<svg>` is
 * refused as an unsupported viewport. The result is frozen and shared by
 * everything that reads the same markup.
 */
export const getDrawnStockPaintFromMarkup = cacheByMarkup(_readDrawnStockPaint);
