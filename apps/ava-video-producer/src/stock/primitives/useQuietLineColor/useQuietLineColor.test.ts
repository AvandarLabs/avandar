import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { useQuietLineColor } from "./useQuietLineColor";

const ACCENT = "#4da3ff";

function QuietLine({ accent }: Readonly<{ accent: string }>): ReactNode {
  return createElement("line", { stroke: useQuietLineColor(accent) });
}

/** The line color under Classic with some of its colors replaced. */
function _getQuietColor({
  accent = ACCENT,
  color = {},
}: Readonly<{ accent?: string; color?: Record<string, string> }> = {}) {
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme: {
      name: "quiet-line",
      themeId: "classic",
      patches: [{ other: { video: { semantic: { color } } } }],
    },
    presetId: "gis-layer-intersection-tally",
  });
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(QuietLine, { accent }),
    }),
  );
  const { ground, inactive, textMuted } =
    makeResolvedVideoThemeFromSource(source).semantic.color;
  const stroke = markup.match(/stroke="([^"]*)"/)![1];
  return {
    stroke,
    inactive,
    textMuted,
    getContrast: (foreground: string) => {
      return TextContrast.getContrastRatioFromColors({
        foreground,
        background: ground,
      });
    },
  };
}

test("a quiet line has the inactive color of an ordinary theme", () => {
  const { stroke, inactive } = _getQuietColor();
  assert.equal(stroke, inactive);
});

test("a clear inactive color gives way to the muted text color", () => {
  const { stroke, textMuted } = _getQuietColor({
    color: { inactive: "#ffffff00" },
  });
  assert.equal(stroke, textMuted);
});

test("a bright inactive color never stands out more than the accent", () => {
  const { stroke, getContrast } = _getQuietColor({
    color: { inactive: "#ffffff" },
  });
  assert.ok(getContrast(stroke) <= getContrast(ACCENT));
  assert.ok(getContrast(stroke) > getContrast(ACCENT) / 1.5);
});

test("a line stays visible where the accent itself is faint", () => {
  const { stroke, getContrast } = _getQuietColor({ accent: "#ffffff08" });
  assert.ok(getContrast(stroke) > 1.2);
});
