import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { DecisionForkInput } from "../DecisionFork.schema";

/**
 * Markup readers shared by the decision-fork suites, so one frame is drawn
 * and read the same way in the behavior and theme tests: through the real
 * provider and registry, never from hand-built props.
 */
export function renderForkFrame({
  input,
  frame,
  patches = [],
  themeId = "classic",
}: Readonly<{
  input: DecisionForkInput;
  frame: number;
  patches?: VideoThemePatch[];
  themeId?: string;
}>): string {
  if (patches.length === 0 && themeId === "classic") {
    return renderToStaticMarkup(
      createElement(StockGraphic, { preset: "decision-fork", frame, input }),
    );
  }
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches,
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "decision-fork",
        frame,
        input,
      }),
    }),
  );
}

/** The one scenario marker's center, in canvas units. */
export function getMarkerPositionFromMarkup(markup: string): number[] {
  const marker = markup.match(
    /data-marker-branch="[^"]+"[^>]*><circle cx="([^"]+)" cy="([^"]+)"/u,
  );
  assert.ok(marker, "The single scenario marker must be present");
  return [Number(marker[1]), Number(marker[2])];
}

/** The paint that may not depend on which branch is selected. */
export function getOpeningPaintFromMarkup(markup: string): string {
  // The disclosure label is invisible through the opening; its column is
  // disclosure geometry, not opening paint, so its x is normalized.
  return markup
    .replaceAll(/data-selected="(?:true|false)"/gu, 'data-selected="x"')
    .replaceAll(/data-marker-branch="[^"]+"/gu, 'data-marker-branch="x"')
    .replaceAll(/<text x="[^"]+" y="557"/gu, '<text x="0" y="557"');
}

/** One branch's closed-gate group markup. */
export function getGateMarkupFromMarkup({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): string {
  const gate = markup.match(
    new RegExp(
      `<g opacity="([^"]+)"[^>]*data-closed-gate="${branchId}"[^>]*>([^<]*(?:<path[^>]*/>|<path[^>]*></path>)[^<]*)</g>`,
      "u",
    ),
  );
  assert.ok(gate, `closed gate hook for ${branchId}`);
  return gate[0];
}

/** One branch's closed-gate opacity on this frame. */
export function getGateOpacityFromMarkup({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): number {
  const gate = getGateMarkupFromMarkup({ markup, branchId }).match(
    /<g opacity="([^"]+)"/u,
  );
  assert.ok(gate);
  return Number(gate[1]);
}

/** The vertices of one `d` attribute, as x/y pairs. */
export function getPathPointsFromD(d: string): Array<[number, number]> {
  const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
    return Number(match[0]);
  });
  return numbers.flatMap((value, index) => {
    return index % 2 === 0
      ? [[value, numbers[index + 1]] as [number, number]]
      : [];
  });
}

/** The selected accent trace's path data. */
export function getTracePathFromMarkup(markup: string): string {
  const trace = markup.match(
    /data-route-trace="selected"[\s\S]*?\bd="([^"]+)"/u,
  );
  assert.ok(trace, "selected route trace hook");
  return trace[1];
}

/** The polyline length of one `d` attribute. */
export function getPathLengthFromD(d: string): number {
  const points = getPathPointsFromD(d);
  return points.slice(1).reduce((total, point, index) => {
    const previous = points[index];
    return total + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
  }, 0);
}

/** The markup one branch paints, from its hook to the next branch's. */
export function getBranchChunkFromMarkup({
  markup,
  branchId,
  branchIds,
}: Readonly<{
  markup: string;
  branchId: string;
  branchIds: readonly string[];
}>): string {
  const start = markup.indexOf(`data-branch="${branchId}"`);
  assert.ok(start >= 0, `branch chunk for ${branchId}`);
  const later = branchIds
    .map((id) => {
      return markup.indexOf(`data-branch="${id}"`, start + 1);
    })
    .filter((index) => {
      return index > start;
    });
  const end = later.length > 0 ? Math.min(...later) : markup.length;
  return markup.slice(start, end);
}

/** The opacity fading the selection label in, read off its group. */
export function getSelectionLabelOpacityFromMarkup(markup: string): number {
  const group = markup.match(/<g opacity="([^"]+)"><text[^>]*y="557"/u);
  assert.ok(group, "selection label group");
  return Number(group[1]);
}

type Rgb = readonly [number, number, number];

function _getRgbFromHex(hex: string): { rgb: Rgb; alpha: number } {
  const digits = hex.replace("#", "");
  const full =
    digits.length === 3
      ? [...digits]
          .map((digit) => {
            return digit + digit;
          })
          .join("")
      : digits;
  const pair = (index: number) => {
    return Number.parseInt(full.slice(index, index + 2), 16);
  };
  return {
    rgb: [pair(0), pair(2), pair(4)],
    alpha: full.length >= 8 ? pair(6) / 255 : 1,
  };
}

function _getLuminanceFromRgb(rgb: Rgb): number {
  const linear = rgb.map((channel) => {
    const scaled = channel / 255;
    return scaled <= 0.03928
      ? scaled / 12.92
      : ((scaled + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/**
 * The WCAG contrast of one painted hex over the ground, honoring the
 * paint's own alpha and element opacity, so a test can prove a muted shape
 * stepped back instead of brightening.
 */
export function getContrastOverGround({
  hex,
  opacity,
  groundHex,
}: Readonly<{ hex: string; opacity: number; groundHex: string }>): number {
  const paint = _getRgbFromHex(hex);
  const ground = _getRgbFromHex(groundHex).rgb;
  const alpha = paint.alpha * opacity;
  const blendChannel = (index: number) => {
    return paint.rgb[index] * alpha + ground[index] * (1 - alpha);
  };
  const blended: Rgb = [blendChannel(0), blendChannel(1), blendChannel(2)];
  const top = Math.max(
    _getLuminanceFromRgb(blended),
    _getLuminanceFromRgb(ground),
  );
  const bottom = Math.min(
    _getLuminanceFromRgb(blended),
    _getLuminanceFromRgb(ground),
  );
  return (top + 0.05) / (bottom + 0.05);
}

/** The ground fill the conditions stand on, read off the first card. */
export function getGroundHexFromMarkup(markup: string): string {
  const card = markup.match(/<rect[^>]*y="302"[^>]*fill="([^"]+)"/u);
  assert.ok(card, "condition card ground fill");
  return card[1];
}

/**
 * One branch's plain outcome outline paint: its stroke hex and effective
 * stroke opacity, from the smooth rect or the rough box paths.
 */
export function getOutcomeOutlineFromChunk(chunk: string): {
  stroke: string;
  strokeOpacity: number;
} {
  const rects = [
    ...chunk.matchAll(/<rect[^>]*y="424"[^>]*stroke="([^"]+)"[^>]*>/gu),
  ];
  if (rects.length > 0) {
    const plain = rects[0][0];
    return {
      stroke: rects[0][1],
      strokeOpacity: Number(plain.match(/stroke-opacity="([^"]+)"/u)?.[1] ?? 1),
    };
  }
  const rough = chunk.match(
    /data-rough-box[^>]*>(?:<path[^>]*>)*?<path[^>]*stroke="([^"]+)"[^>]*(?:stroke-opacity="([^"]+)")?/u,
  );
  assert.ok(rough, "outcome outline, smooth or rough");
  return { stroke: rough[1], strokeOpacity: Number(rough[2] ?? 1) };
}

/** The chosen outcome's accent overlay opacity inside its branch chunk. */
export function getOutcomeAccentOpacityFromChunk(chunk: string): number {
  const rects = [
    ...chunk.matchAll(/<rect[^>]*y="424"[^>]*stroke-opacity="([^"]+)"[^>]*>/gu),
  ];
  if (rects.length > 0) {
    return Number(rects[0][1]);
  }
  const rough = [
    ...chunk.matchAll(/<g stroke-opacity="([^"]+)" data-rough-box/gu),
  ];
  assert.ok(rough.length > 0, "accent overlay, smooth or rough");
  return Number(rough[0][1]);
}
