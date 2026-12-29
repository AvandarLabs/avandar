import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StockRect } from "../../StockRect";
import { SteadyRect } from "../SteadyRect";
import { SteadyShape } from "../SteadyShape";
import { getHandDrawnInkFromMarkup } from "./getHandDrawnInkFromMarkup";
import type { ReactNode } from "react";
import { propEq } from "@avandar/utils";

const BOX = {
  x: 300,
  y: 198,
  width: 180,
  height: 354,
  rx: 8,
  fill: "#142632",
  stroke: "#f0ba83",
  strokeWidth: 6,
};

/** Draws under Classic, or under the wildest sketch a theme may name. */
function _draw({
  children,
  isWild,
}: Readonly<{ children: ReactNode; isWild: boolean }>): string {
  const extreme = isWild
    ? STOCK_THEME_EXTREMES.find(propEq("name", "wildest-lines"))!
    : { name: "classic", themeId: "classic", patches: [] };
  return renderToStaticMarkup(
    <VideoThemeProvider
      source={makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "portable-work-transfer",
      })}
      element="none"
    >
      {children}
    </VideoThemeProvider>,
  );
}

/** A bench front in the theme's own sketch. */
function Bench(): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "path", d: "M36 556 H294" }}
      profile={sketch.shape}
      stroke="#2a404e"
      strokeWidth={4}
      fill="#101e28"
      opacity={0.5}
    />
  );
}

test("a smooth theme draws the same box as any other stock box", () => {
  assert.equal(
    _draw({ children: <SteadyRect data-box="a" {...BOX} />, isWild: false }),
    _draw({ children: <StockRect data-box="a" {...BOX} />, isWild: false }),
  );
});

test("a hand-drawn box keeps its exact fill and its outline by the edge", () => {
  const markup = _draw({
    children: (
      <SteadyRect data-box="a" opacity={0.4} strokeDasharray="4 2" {...BOX} />
    ),
    isWild: true,
  });
  assert.match(
    markup,
    /^<g data-box="a" opacity="0.4" stroke-dasharray="4 2"[^>]*><g><rect x="300" y="198" width="180" height="354" fill="#142632"/,
  );
  const [outline] = getHandDrawnInkFromMarkup(markup);
  // Three units of a six unit line lie outside the edge it draws.
  assert.ok(outline.top >= 193 && outline.bottom <= 557);
  assert.ok(outline.left >= 295 && outline.right <= 485);
});

test("a box without an outline is a plain box in every theme", () => {
  const { stroke: _stroke, ...plain } = BOX;
  const children = <SteadyRect {...plain} />;
  assert.equal(
    _draw({ children, isWild: true }),
    _draw({ children: <StockRect {...plain} />, isWild: false }),
  );
});

test("a hand-drawn path fades as one, with its fill and line apart", () => {
  const wild = _draw({ children: <Bench />, isWild: true });
  assert.match(wild, /^<g opacity="0.5">/);
  assert.equal(wild.match(/opacity=/g)?.length, 1);
  assert.match(wild, /<path d="M36 556 H294" fill="#101e28"/);
  assert.match(
    _draw({ children: <Bench />, isWild: false }),
    /^<path [^>]*d="M36 556 H294"[^>]*>(<\/path>)?$|^<path d="M36 556 H294"/,
  );
});
