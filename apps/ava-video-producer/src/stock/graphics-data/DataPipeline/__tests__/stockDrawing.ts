/*
 * Draws one stock frame the way an export does and reads what it paints, in
 * canvas units. Shared by the tests of the presets that show one ordered
 * state per frame: DataPipeline, EventBus, DotMatrix and CapabilityMatrix.
 */
import { JSDOM } from "jsdom";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getOutlinesFromElement } from "../../SourceMerge/__tests__/paintOutlines";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../contracts/StockContract.types";

/** The painted box of something, strokes included. */
export type InkBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Classic with one patch of its semantic video tokens. */
export function makeClassicExtreme(
  name: string,
  semantic: Readonly<Record<string, unknown>>,
): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } } as VideoThemePatch],
  };
}

/** The themes the app ships for graphics. */
export const BUILT_IN_THEMES: readonly StockThemeExtreme[] = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
].map((themeId) => {
  return { name: themeId, themeId, patches: [] };
});

/** A curve that first runs back and later passes its target. */
const ANTICIPATING = [0.25, -1, 0.75, 2];

/** Every shared extreme, and the ones no shared table holds. */
export const THEME_ROWS: readonly StockThemeExtreme[] = [
  ...BUILT_IN_THEMES,
  ...STOCK_THEME_EXTREMES,
  ...["travel", "entrance", "exit", "depart"].map((step) => {
    return makeClassicExtreme(`anticipating-${step}`, {
      motion: { [step]: { easing: ANTICIPATING } },
    });
  }),
  makeClassicExtreme("anticipating-reveal", {
    motion: { reveal: { easing: ANTICIPATING, duration: 60 } },
  }),
  makeClassicExtreme("long-steps", {
    motion: Object.fromEntries([
      ...["press", "chip", "panel", "hero"].map((step) => {
        return [step, 40];
      }),
      ...["entrance", "exit", "reveal"].map((step) => {
        return [step, { duration: 40 }];
      }),
    ]),
  }),
  makeClassicExtreme("heaviest-lines", { stroke: { default: 12, scale: 3 } }),
  makeClassicExtreme("slow-and-wide", {
    motion: { tempo: 0.8, staggerScale: 3 },
  }),
  makeClassicExtreme("fast-and-together", {
    motion: { tempo: 1.5, staggerScale: 0 },
  }),
  makeClassicExtreme("standing-still", {
    motion: { tempo: 0, staggerScale: 0 },
  }),
];

type ThemeSource = ReturnType<typeof makeVideoThemeSourceFromStockThemeExtreme>;

/** Resolved once, because a sweep draws hundreds of frames under one theme. */
const SOURCES = new WeakMap<StockThemeExtreme, Map<string, ThemeSource>>();

function _getThemeSource(
  options: Parameters<typeof makeVideoThemeSourceFromStockThemeExtreme>[0],
): ThemeSource {
  const { extreme, presetId } = options;
  const known = SOURCES.get(extreme) ?? new Map<string, ThemeSource>();
  const source =
    known.get(presetId) ?? makeVideoThemeSourceFromStockThemeExtreme(options);
  SOURCES.set(extreme, known.set(presetId, source));
  return source;
}

/** One stock frame under one theme, as an element a test can mount. */
export function makeStockElement({
  request,
  frame,
  extreme = BUILT_IN_THEMES[0],
}: Readonly<{
  request: StockRequest;
  frame: number;
  extreme?: StockThemeExtreme;
}>): ReactNode {
  return createElement(VideoThemeProvider, {
    source: _getThemeSource({
      extreme,
      presetId: request.preset,
    }),
    element: "none",
    children: createElement(StockGraphic, { ...request, frame }),
  });
}

/** The markup of one stock frame under one theme. */
export function drawStock(
  options: Parameters<typeof makeStockElement>[0],
): string {
  return renderToStaticMarkup(makeStockElement(options));
}

const { window } = new JSDOM("");

/** What one drawn frame paints. */
export type StockDrawing = Readonly<{
  markup: string;
  all: (selector: string) => Element[];
  /** Opacity after every group around the element, without the loop fade. */
  opacity: (element: Element) => number;
  /** The painted box of an element's shapes, or undefined without any. */
  ink: (element: Element) => InkBox | undefined;
}>;

/** Every element that paints a shape. */
export const SHAPES = "path, circle, ellipse, rect, line";

function _getAncestors(element: Element): Element[] {
  const parent = element.parentElement;
  return parent && parent.tagName.toLowerCase() !== "svg"
    ? [element, ..._getAncestors(parent)]
    : [element];
}

function _getOffset(element: Element): { x: number; y: number } {
  return _getAncestors(element).reduce(
    (offset, ancestor) => {
      const transform = ancestor.getAttribute("transform") ?? "";
      const [, x = "0", y = "0"] =
        /translate\(([-\d.e]+)[ ,]+([-\d.e]+)/u.exec(transform) ?? [];
      return { x: offset.x + Number(x), y: offset.y + Number(y) };
    },
    { x: 0, y: 0 },
  );
}

function _getShapeInk(shape: Element): InkBox {
  const offset = _getOffset(shape);
  const attribute = (name: string): number => {
    return Number(shape.getAttribute(name) ?? 0);
  };
  const points =
    shape.tagName.toLowerCase() === "line"
      ? [
          { x: attribute("x1") + offset.x, y: attribute("y1") + offset.y },
          { x: attribute("x2") + offset.x, y: attribute("y2") + offset.y },
        ]
      : getOutlinesFromElement({ element: shape, offset }).flatMap(
          ({ points: outline }) => {
            return [...outline];
          },
        );
  const stroke = shape.getAttribute("stroke");
  const half =
    stroke && stroke !== "none"
      ? Number(shape.getAttribute("stroke-width") ?? 1) / 2
      : 0;
  const xs = points.map(({ x }) => {
    return x;
  });
  const ys = points.map(({ y }) => {
    return y;
  });
  const box = {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
  // A straight line with flat ends is no longer than its two points.
  const isFlat = !shape.getAttribute("stroke-linecap");
  const halfX = isFlat && box.top === box.bottom ? 0 : half;
  const halfY = isFlat && box.left === box.right ? 0 : half;
  return {
    left: box.left - halfX,
    right: box.right + halfX,
    top: box.top - halfY,
    bottom: box.bottom + halfY,
  };
}

/** The smallest box around several. */
export function joinInk(boxes: readonly InkBox[]): InkBox {
  return boxes.reduce((joined, box) => {
    return {
      left: Math.min(joined.left, box.left),
      top: Math.min(joined.top, box.top),
      right: Math.max(joined.right, box.right),
      bottom: Math.max(joined.bottom, box.bottom),
    };
  });
}

/** Whether two painted boxes share any area. */
export function doBoxesMeet(first: InkBox, second: InkBox): boolean {
  return (
    first.left < second.right &&
    second.left < first.right &&
    first.top < second.bottom &&
    second.top < first.bottom
  );
}

/** Reads one drawn frame. */
export function readDrawing(markup: string): StockDrawing {
  const root = window.document.createElement("main");
  root.innerHTML = markup;
  return {
    markup,
    all: (selector) => {
      return Array.from(root.querySelectorAll(selector));
    },
    opacity: (element) => {
      // The outermost group carries the loop fade.
      return _getAncestors(element)
        .slice(0, -1)
        .reduce((opacity, ancestor) => {
          return opacity * Number(ancestor.getAttribute("opacity") ?? 1);
        }, 1);
    },
    ink: (element) => {
      const shapes = element.matches(SHAPES)
        ? [element]
        : Array.from(element.querySelectorAll(SHAPES));
      return shapes.length > 0 ? joinInk(shapes.map(_getShapeInk)) : undefined;
    },
  };
}

/** Draws one stock frame and reads it. */
export function readStock(
  options: Parameters<typeof makeStockElement>[0],
): StockDrawing {
  return readDrawing(drawStock(options));
}

/** Every quarter frame from one frame to another, both included. */
export function getQuarterFrames(from: number, to: number): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}

/** Runs a drawing and returns what React complained about meanwhile. */
export function getReactErrors(draw: () => void): string[] {
  const errors: string[] = [];
  const original = console.error;
  console.error = (...messages: unknown[]) => {
    errors.push(messages.join(" "));
  };
  try {
    draw();
  } finally {
    console.error = original;
  }
  return errors;
}
