import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { sourceMergeDefaultInput } from "../../../presets/SourceMerge/SourceMerge.fixtures";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { SourceMergeInput } from "../../../presets/SourceMerge/SourceMerge.schema";
import type { ReactElement } from "react";

/** The least paint that can be told from the empty ground. */
export const VISIBLE_OPACITY = 0.15;

/** One source-merge frame to draw in a review test. */
export type SourceMergeRenderOptions = Readonly<{
  frame: number;
  input?: SourceMergeInput;
  extreme?: StockThemeExtreme;
  patches?: VideoThemePatch[];
}>;

/** One frame's element, for a tree a test mounts or draws on its own. */
export function makeSourceMergeElement(
  options: Readonly<SourceMergeRenderOptions>,
): ReactElement {
  const { frame, input = sourceMergeDefaultInput, extreme, patches } = options;
  const graphic = createElement(StockGraphic, {
    preset: "source-merge",
    frame,
    input,
  });
  const source = extreme
    ? makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "source-merge",
      })
    : patches
      ? makeVideoThemeSourceFromStockThemeExtreme({
          extreme: { name: "patched", themeId: "classic", patches },
          presetId: "source-merge",
        })
      : undefined;
  return source
    ? createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: graphic,
      })
    : graphic;
}

/** Draws one source-merge frame on its own. */
export function renderSourceMerge(
  options: Readonly<SourceMergeRenderOptions>,
): string {
  return renderToStaticMarkup(makeSourceMergeElement(options));
}

/** Attributes of one tag, whatever order a mounted tree wrote them in. */
export function getTagAttributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/([\w-]+)="([^"]*)"/gu)].map((match) => {
      return [match[1], match[2]];
    }),
  );
}

/** Every tag carrying one hook, with its place in paint order. */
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

/** The destination group's painted opacity in one frame. */
export function getDestinationOpacity(markup: string): number {
  const [tag] = getHookedTags({
    markup,
    hook: `data-merge-destination="true"`,
  });
  assert.ok(tag, "destination hook");
  return Number(tag.attrs.opacity ?? 0);
}

/** Markup inside the group carrying one hook, up to the group's own end. */
export function getHookSegment({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): string {
  const start = markup.indexOf(hook);
  assert.ok(start >= 0, `hook ${hook}`);
  const inside = markup.slice(start);
  const groupTags = [...inside.matchAll(/<(\/?)g\b[^>]*>/gu)];
  const end = groupTags.find((_, index) => {
    const depth = groupTags.slice(0, index + 1).reduce((total, tag) => {
      return total + (tag[1] ? -1 : 1);
    }, 1);
    return depth === 0;
  });
  assert.ok(end, `group of ${hook} ends`);
  return inside.slice(0, end.index);
}

type PaintedPath = Readonly<{
  points: Array<[number, number]>;
  strokeWidth: number;
}>;

function _getPathPoints(pathData: string): Array<[number, number]> {
  const numbers = [...pathData.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
    return Number(match[0]);
  });
  return numbers.flatMap((value, index) => {
    return index % 2 === 0
      ? [[value, numbers[index + 1]] as [number, number]]
      : [];
  });
}

function _getPaintedPaths(segment: string): PaintedPath[] {
  return [...segment.matchAll(/<path[^>]*>/gu)].flatMap((match) => {
    const attrs = getTagAttributes(match[0]);
    return attrs.d
      ? [
          {
            points: _getPathPoints(attrs.d),
            strokeWidth: Number(attrs["stroke-width"] ?? 1),
          },
        ]
      : [];
  });
}

/** Painted bounds of a hooked group, half its stroke included. */
export function getInkBounds({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const paths = _getPaintedPaths(getHookSegment({ markup, hook }));
  assert.ok(paths.length > 0, `painted paths for ${hook}`);
  const xs = paths.flatMap(({ points, strokeWidth }) => {
    return points.flatMap(([x]) => {
      return [x - strokeWidth / 2, x + strokeWidth / 2];
    });
  });
  const ys = paths.flatMap(({ points, strokeWidth }) => {
    return points.flatMap(([, y]) => {
      return [y - strokeWidth / 2, y + strokeWidth / 2];
    });
  });
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** Length of the painted polyline in a hooked group. */
export function getFrontLength({
  markup,
  hook,
}: Readonly<{ markup: string; hook: string }>): number {
  if (!markup.includes(hook)) {
    return 0;
  }
  const paths = _getPaintedPaths(getHookSegment({ markup, hook }));
  return paths.reduce((total, { points }) => {
    const length = points.slice(1).reduce((sum, point, index) => {
      const before = points[index];
      return sum + Math.hypot(point[0] - before[0], point[1] - before[1]);
    }, 0);
    return total + length;
  }, 0);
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

/** The thickest legal merge rim: width 12 at stroke scale 3. */
export const THICK_MERGE_EXTREME: StockThemeExtreme = {
  name: "thick-merge-rim",
  themeId: "classic",
  patches: [
    {
      components: {
        SourceMerge: { defaultProps: { mergeStrokeWidth: 12 } },
      },
    },
    { other: { video: { semantic: { stroke: { scale: 3 } } } } },
  ],
};

/** A graphic margin as wide as the way from a card's side to the hub center. */
export const MARGIN_282_PATCHES: VideoThemePatch[] = [
  {
    other: {
      video: { semantic: { layout: { graphic: { margin: 282 } } } },
    },
  },
];
