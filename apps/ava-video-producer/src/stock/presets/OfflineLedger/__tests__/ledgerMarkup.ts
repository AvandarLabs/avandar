import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { DEFAULT_INPUT } from "../OfflineLedger.fixtures";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { Input } from "../OfflineLedger.schema";
import type { ReactElement } from "react";

/** The least paint that can be told from the empty ground. */
export const VISIBLE_OPACITY = 0.15;

/** One offline-ledger frame to draw in a review test. */
export type LedgerRenderOptions = Readonly<{
  frame: number;
  input?: Input;
  extreme?: StockThemeExtreme;
}>;

/** One frame's element, for a tree a test mounts or draws on its own. */
export function makeLedgerElement(
  options: Readonly<LedgerRenderOptions>,
): ReactElement {
  const { frame, input = DEFAULT_INPUT, extreme } = options;
  const graphic = createElement(StockGraphic, {
    preset: "offline-ledger",
    frame,
    input,
  });
  if (!extreme) {
    return graphic;
  }
  return createElement(VideoThemeProvider, {
    source: makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: "offline-ledger",
    }),
    element: "none",
    children: graphic,
  });
}

/** Draws one offline-ledger frame on its own. */
export function renderLedger(options: Readonly<LedgerRenderOptions>): string {
  return renderToStaticMarkup(makeLedgerElement(options));
}

/** Attributes of one tag, whatever order a mounted tree wrote them in. */
export function getTagAttributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/([\w-]+)="([^"]*)"/gu)].map((match) => {
      return [match[1], match[2]];
    }),
  );
}

/** Every tag carrying one hook, in paint order. */
export function getHookedTags({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): Array<{
  at: number;
  attrs: Record<string, string>;
}> {
  return [...markup.matchAll(/<[^>]+>/gu)].flatMap((match) => {
    return match[0].includes(hook)
      ? [{ at: match.index, attrs: getTagAttributes(match[0]) }]
      : [];
  });
}

/** How many times a pattern is painted in one frame. */
export function countMatches({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): number {
  return (markup.match(pattern) ?? []).length;
}

/** One entry group's painted opacity in one frame. */
export function getEntryOpacity({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): number {
  const entry = getHookedTags({ markup, hook: `data-ledger-entry=` }).find(
    ({ attrs }) => {
      return attrs["data-ledger-entry"] === id;
    },
  );
  assert.ok(entry, `entry ${id} opacity`);
  return Number(entry.attrs.opacity ?? 0);
}

/** The drawer emphasis group's painted opacity in one frame. */
export function getEmphasisOpacity(markup: string): number {
  const [tag] = getHookedTags({
    markup,
    hook: `data-ledger-emphasis="true"`,
  });
  assert.ok(tag, "emphasis hook");
  return Number(tag.attrs.opacity ?? 0);
}

/** Whether one entry position's row mark has confirmed. */
export function isMarkConfirmed({
  markup,
  index,
}: Readonly<{ markup: string; index: number }>): boolean {
  const [tag] = getHookedTags({
    markup,
    hook: `data-ledger-mark="${index}"`,
  });
  assert.ok(tag, `mark ${index}`);
  return tag.attrs["data-mark-confirmed"] === "true";
}

type PaintedBox = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
  strokeWidth: number;
}>;

function _getBoxFromPath(attrs: Record<string, string>): PaintedBox {
  const reach = Number(attrs["stroke-width"] ?? 1) / 2;
  const numbers = (attrs.d.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
  const xs = numbers.filter((_, position) => {
    return position % 2 === 0;
  });
  const ys = numbers.filter((_, position) => {
    return position % 2 === 1;
  });
  return {
    left: Math.min(...xs) - reach,
    top: Math.min(...ys) - reach,
    right: Math.max(...xs) + reach,
    bottom: Math.max(...ys) + reach,
    strokeWidth: Number(attrs["stroke-width"] ?? 1),
  };
}

function _getBoxFromRect(attrs: Record<string, string>): PaintedBox {
  const reach = Number(attrs["stroke-width"] ?? 1) / 2;
  return {
    left: Number(attrs.x) - reach,
    top: Number(attrs.y) - reach,
    right: Number(attrs.x) + Number(attrs.width) + reach,
    bottom: Number(attrs.y) + Number(attrs.height) + reach,
    strokeWidth: Number(attrs["stroke-width"] ?? 1),
  };
}

function _getUnionBox(boxes: PaintedBox[]): PaintedBox {
  return {
    left: Math.min(
      ...boxes.map(({ left }) => {
        return left;
      }),
    ),
    top: Math.min(
      ...boxes.map(({ top }) => {
        return top;
      }),
    ),
    right: Math.max(
      ...boxes.map(({ right }) => {
        return right;
      }),
    ),
    bottom: Math.max(
      ...boxes.map(({ bottom }) => {
        return bottom;
      }),
    ),
    strokeWidth: Math.max(
      ...boxes.map(({ strokeWidth }) => {
        return strokeWidth;
      }),
    ),
  };
}

/** Painted bounds of the emphasis group, half its stroke included. */
export function getEmphasisBounds(markup: string): PaintedBox {
  const start = markup.indexOf(`data-ledger-emphasis="true"`);
  assert.ok(start >= 0, "emphasis hook");
  const followingEntry = markup.indexOf("data-ledger-entry=", start);
  const segment =
    followingEntry < 0
      ? markup.slice(start)
      : markup.slice(start, followingEntry);
  const boxes = [...segment.matchAll(/<(?:path|rect)[^>]*>/gu)].flatMap(
    (match) => {
      const attrs = getTagAttributes(match[0]);
      if (attrs.d) {
        return [_getBoxFromPath(attrs)];
      }
      return attrs.x ? [_getBoxFromRect(attrs)] : [];
    },
  );
  assert.ok(boxes.length > 0, "emphasis boxes");
  return _getUnionBox(boxes);
}

/** The four built-in themes as extremes with no patches. */
export const BUILT_IN_EXTREMES: StockThemeExtreme[] = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
].map((themeId) => {
  return { name: themeId, themeId, patches: [] };
});

/** The wildest hand-drawn lines a theme may name. */
export const WILDEST_EXTREME = STOCK_THEME_EXTREMES.find(({ name }) => {
  return name === "wildest-lines";
})!;

/** A theme whose mark press takes no frames at all. */
export const ZERO_PRESS_EXTREME: StockThemeExtreme = {
  name: "zero-press",
  themeId: "classic",
  patches: [{ other: { video: { semantic: { motion: { press: 0 } } } } }],
};
