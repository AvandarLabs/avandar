import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { PairedContrast } from "../PairedContrast";
import { DEFAULT_INPUT } from "../PairedContrast.fixtures";
import type { StockRequest } from "../../../contracts/StockContract.types";
import type { Input } from "../PairedContrast.schema";

/** Renders the preset directly on the classic fallback for markup checks. */
export function renderPairedContrast({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(PairedContrast, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}

type DrawStockThemedOptions = {
  request: StockRequest;
  frame: number;
  themeId: string;
  motion?: Readonly<Record<string, unknown>>;
  semantic?: Readonly<Record<string, unknown>>;
};

/** Draws one stock graphic frame under a built-in theme for ink checks. */
export function drawStockThemed({
  request,
  frame,
  themeId,
  motion,
  semantic,
}: Readonly<DrawStockThemedOptions>): string {
  const patchedSemantic = {
    ...semantic,
    ...(motion === undefined
      ? {}
      : { motion: { ...motion, easingProfile: "authored" } }),
  };
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    ...(Object.keys(patchedSemantic).length === 0
      ? {}
      : { patches: [{ other: { video: { semantic: patchedSemantic } } }] }),
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

/** Reads one attribute value from a rendered SVG tag in a markup check. */
export function getAttributeFromTag({
  tag,
  name,
}: Readonly<{ tag: string; name: string }>): string {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  assert.ok(match, `${name} in ${tag}`);
  return match[1];
}

type GetBandFromMarkupResult = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  strokeOpacity: number;
};

/** Parses the focus band rect a rendered frame drew, for geometry checks. */
export function getBandFromMarkup(markup: string): GetBandFromMarkupResult {
  const match = markup.match(/<rect[^>]*data-comparison-band[^>]*>/);
  assert.ok(match, "band rect");
  const tag = match[0];
  const value = (name: string) => {
    return getAttributeFromTag({ tag, name });
  };
  return {
    id: value("data-comparison-band"),
    x: Number(value("x")),
    y: Number(value("y")),
    width: Number(value("width")),
    height: Number(value("height")),
    fill: value("fill"),
    fillOpacity: Number(value("fill-opacity")),
    stroke: value("stroke"),
    strokeWidth: tag.includes("stroke-width=")
      ? Number(value("stroke-width"))
      : 1,
    strokeOpacity: Number(value("stroke-opacity")),
  };
}

/** Slices one criterion group out of rendered markup for its ink checks. */
export function getCriterionGroupFromMarkup({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): string {
  const start = markup.indexOf(`data-criterion="${id}"`);
  assert.ok(start >= 0, id);
  const rest = markup.slice(start);
  const followingStart = rest.indexOf("data-criterion=", 1);
  return followingStart > 0 ? rest.slice(0, followingStart) : rest;
}

/**
 * Estimates one criterion row's classic ink from its rendered baselines,
 * using Arial ascent and descent shares, for band clearance checks.
 */
export function getCriterionInkFromMarkup({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): { top: number; bottom: number } {
  const group = getCriterionGroupFromMarkup({ markup, id });
  const texts = [
    ...group.matchAll(
      /<text[^>]*\sy="([^"]+)"[^>]*font-size="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g,
    ),
  ];
  assert.equal(texts.length, 3, id);
  const bounds = texts.map(([, y, size, inner]) => {
    const fontSize = Number(size);
    const lines = (inner.match(/<tspan/g) ?? []).length;
    const first = Number(y);
    const last = first + (lines - 1) * fontSize * 1.3;
    return { top: first - fontSize * 0.905, bottom: last + fontSize * 0.212 };
  });
  return {
    top: Math.min(
      ...bounds.map(({ top }) => {
        return top;
      }),
    ),
    bottom: Math.max(
      ...bounds.map(({ bottom }) => {
        return bottom;
      }),
    ),
  };
}

const STUDIO_SLOT_SPECS = [
  { field: "label", x: 480, width: 144, fontSize: 14 },
  { field: "leftText", x: 224, width: 288, fontSize: 18 },
  { field: "rightText", x: 736, width: 288, fontSize: 18 },
] as const;

type StudioSlotSpec = (typeof STUDIO_SLOT_SPECS)[number];

type GetStudioSlotBoxesOptions = {
  markup: string;
  row: Input["criteria"][number];
  focusIndex: number;
  role: ReturnType<
    typeof makeResolvedVideoThemeFromSource
  >["semantic"]["text"]["graphic"]["data"];
  spec: StudioSlotSpec;
};

function _getStudioSlotBoxes({
  markup,
  row,
  focusIndex,
  role,
  spec,
}: Readonly<GetStudioSlotBoxesOptions>) {
  const { field, x, width, fontSize } = spec;
  const slotId = `criteria.${focusIndex}.${field}`;
  const textMatch = markup.match(
    new RegExp(`<text[^>]*data-text-slot="${slotId}"[^>]*>([\\s\\S]*?)</text>`),
  );
  assert.ok(textMatch, slotId);
  const baselines = [...textMatch[1].matchAll(/<tspan[^>]*\sy="([^"]+)"/g)].map(
    ([, y]) => {
      return Number(y);
    },
  );
  assert.ok(baselines.length > 0, slotId);
  const slot = getWrappedSlotFromHint({
    item: "paired-contrast",
    role,
    tokenPath: "text.graphic.data",
    text: row[field],
    fontSize,
    x,
    y: Math.min(...baselines),
    width,
    maxLines: 4,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath: ["criteria", focusIndex, field] },
  });
  return getStockSlotLineBounds(slot);
}

/**
 * Measures the focused row's real studio ink bounds at its rendered
 * baselines, for band clearance checks under the curated faces.
 */
export function getStudioInkFromMarkup({
  markup,
  input,
  themeId,
}: Readonly<{
  markup: string;
  input: Input;
  themeId: string;
}>): { top: number; bottom: number } {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  const role = makeResolvedVideoThemeFromSource(
    VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
  ).semantic.text.graphic.data;
  const focusIndex = input.criteria.findIndex(({ id }) => {
    return id === input.focusCriterionId;
  });
  const row = input.criteria[focusIndex];
  const boxes = STUDIO_SLOT_SPECS.flatMap((spec) => {
    return _getStudioSlotBoxes({ markup, row, focusIndex, role, spec });
  });
  assert.ok(boxes.length > 0, "studio ink boxes");
  return {
    top: Math.min(
      ...boxes.map(({ yMin }) => {
        return yMin;
      }),
    ),
    bottom: Math.max(
      ...boxes.map(({ yMax }) => {
        return yMax;
      }),
    ),
  };
}

function _getBracketPaint({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>) {
  const group = getCriterionGroupFromMarkup({ markup, id });
  const path = group.match(
    /data-pair-bracket="[^"]+"><path d="([^"]+)"[^>]*stroke-width="([^"]+)"/,
  );
  if (!path) {
    return undefined;
  }
  const coords = path[1].match(/M388 ([-\d.]+) H404 V([-\d.]+)/);
  assert.ok(coords, path[1]);
  const halfStroke = Number(path[2]) / 2;
  return {
    top: Number(coords[1]) - halfStroke,
    bottom: Number(coords[2]) + halfStroke,
  };
}

function _assertBracketClearance({
  markup,
  input,
  band,
}: Readonly<{
  markup: string;
  input: Input;
  band: ReturnType<typeof getBandFromMarkup>;
}>): void {
  const bandPaint = {
    top: band.y - band.strokeWidth / 2,
    bottom: band.y + band.height + band.strokeWidth / 2,
  };
  const paints = input.criteria.map(({ id }) => {
    return { id, paint: _getBracketPaint({ markup, id }) };
  });
  paints.forEach(({ id, paint }, index) => {
    assert.ok(paint, id);
    if (id !== input.focusCriterionId) {
      assert.ok(
        paint.bottom < bandPaint.top || paint.top > bandPaint.bottom,
        `band paint touches ${id} bracket`,
      );
    }
    const following = paints[index + 1];
    if (following) {
      assert.ok(following.paint, following.id);
      assert.ok(
        following.paint.top > paint.bottom,
        `brackets ${id} and ${following.id} touch`,
      );
    }
  });
}

/**
 * Asserts the settled band keeps 12 units from its row's classic ink and
 * touches no neighbouring row or the footer in one rendered frame.
 */
export function assertBandClearance({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): void {
  const band = getBandFromMarkup(markup);
  assert.equal(band.id, input.focusCriterionId);
  const ownInk = getCriterionInkFromMarkup({
    markup,
    id: input.focusCriterionId,
  });
  const innerTop = band.y + band.strokeWidth / 2;
  const innerBottom = band.y + band.height - band.strokeWidth / 2;
  assert.ok(ownInk.top - innerTop >= 12, `top ${ownInk.top - innerTop}`);
  assert.ok(innerBottom - ownInk.bottom >= 12, "bottom clearance");
  input.criteria.forEach(({ id }) => {
    if (id === input.focusCriterionId) {
      return;
    }
    const ink = getCriterionInkFromMarkup({ markup, id });
    assert.ok(
      band.y + band.height < ink.top || band.y > ink.bottom,
      `band touches ${id}`,
    );
  });
  const footer = markup.match(
    /<text[^>]*\sy="([^"]+)"[^>]*font-size="16"[^>]*>([\s\S]*?)<\/text>/,
  );
  assert.ok(footer, "footer text");
  const footerTop = Number(footer[1]) - 16 * 0.905;
  assert.ok(band.y + band.height < footerTop, "band clears footer");
  assert.ok(footerTop > 554, "footer clears panel bottom");
  if (input.showPairBrackets) {
    _assertBracketClearance({ markup, input, band });
  }
}
