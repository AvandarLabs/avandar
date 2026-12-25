import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { useQuietLineColor, type LineBackground } from "./useQuietLineColor";

const ACCENT = "#4da3ff";

type Props = Readonly<{ accent: string; on: LineBackground }>;

function QuietLine(props: Props): ReactNode {
  return createElement("line", { stroke: useQuietLineColor(props) });
}

/** The line color under Classic with some of its colors replaced. */
function _getQuietColor({
  accent = ACCENT,
  on = "ground",
  color = {},
}: Partial<Props> & Readonly<{ color?: Record<string, string> }> = {}) {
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
      children: createElement(QuietLine, { accent, on }),
    }),
  );
  const resolved = makeResolvedVideoThemeFromSource(source).semantic.color;
  const { inactive, textMuted } = resolved;
  const stroke = markup.match(/stroke="([^"]*)"/)![1];
  return {
    stroke,
    inactive,
    textMuted,
    getContrast: (foreground: string) => {
      return TextContrast.getContrastRatioFromColors({
        foreground,
        background: resolved[on],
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

test("a line on a card is told from the card, and not from the ground", () => {
  const color = { surface: "#4b5a68", inactive: "#52616f" };
  const onGround = _getQuietColor({ color });
  assert.equal(onGround.stroke, onGround.inactive);
  const onCard = _getQuietColor({ color, on: "surface" });
  assert.notEqual(onCard.stroke, onCard.inactive);
  assert.ok(onCard.getContrast(onCard.stroke) >= 1.45);
  assert.ok(onCard.getContrast(onCard.stroke) <= onCard.getContrast(ACCENT));
});

test("a card that hides every quiet color gets a line in black or white", () => {
  ["#ffffff", "#000000"].forEach((surface) => {
    const { stroke, getContrast } = _getQuietColor({
      color: { surface, inactive: surface, textMuted: surface },
      on: "surface",
    });
    assert.ok(getContrast(stroke) >= 1.45, `${surface} ${stroke}`);
    assert.ok(getContrast(stroke) <= getContrast(ACCENT), surface);
  });
});
