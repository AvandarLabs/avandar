import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  barRaceChangedInput,
  barRaceDefaultInput,
} from "../../../presets/BarRace/BarRace.fixtures";
import { barRaceInputSchema } from "../../../presets/BarRace/BarRace.schema";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { SvgTextElementEnvelope } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import type { BarRaceInput } from "../../../presets/BarRace/BarRace.schema";
import type { ReactElement } from "react";

/** One bar-race frame to draw in a test. */
export type BarRaceRenderOptions = {
  frame: number;
  input?: BarRaceInput;
  extreme?: StockThemeExtreme;
};

type BarRow = readonly [
  label: string,
  start: number,
  end: number,
  from: number,
  to: number,
  color: string,
];

function _makeInput(rows: readonly BarRow[]): BarRaceInput {
  return barRaceInputSchema.parse({
    heading: "Four series, one scale",
    showLegend: true,
    bars: rows.map(([label, start, end, from, to, color]) => {
      return { label, start, end, from, to, color };
    }),
  });
}

const RISING = "$color.positive";
const SAME = "$color.accentAlt";

/** The inputs that are hardest to tell apart, each valid for the schema. */
export const BAR_RACE_INPUTS = {
  /** Four bars, with two pairs that trade ranks in one moment. */
  default: barRaceDefaultInput,
  /** One bar without a legend. */
  changed: barRaceChangedInput,
  /** Two bars of one color, placed against their numbers. */
  against: _makeInput([
    ["Falling", 100, 0, 1, 0, SAME],
    ["Rising", 20, 90, 0, 1, SAME],
  ]),
  /** Four bars of one name and three colors that turn their order around. */
  reversing: _makeInput([
    ["illicit fill", 90, 40, 0, 3, SAME],
    ["illicit fill", 30, 95, 1, 2, "$color.highlight"],
    ["illicit fill", 75, 20, 2, 1, "$color.highlight"],
    ["illicit fill", 15, 70, 3, 0, "$color.inactive"],
  ]),
  /** Four bars that stay equally long while they all pass each other. */
  equal: _makeInput(
    [0, 1, 2, 3].map((rank): BarRow => {
      return ["Twin", 60, 60, rank, 3 - rank, SAME];
    }),
  ),
  /** Four long and short bars that share one row while lines pass them. */
  stacked: _makeInput([
    ["First", 99, 84, 0, 3, SAME],
    ["Second", 81, 73, 1, 2, RISING],
    ["Third", 9, 35, 2, 1, "$color.highlight"],
    ["Fourth", 14, 36, 3, 0, "$color.inactive"],
  ]),
  /** Both ends of the scale throughout. */
  ends: _makeInput([
    ["Zero", 0, 0, 0, 1, SAME],
    ["Whole", 100, 100, 1, 0, RISING],
  ]),
} as const;

const CLASSIC = { name: "classic", themeId: "classic", patches: [] };
/** Resolving a theme takes far longer than drawing a frame with it. */
const SOURCES = new WeakMap<StockThemeExtreme, VideoThemeSource>();

function _getSourceFromExtreme(extreme: StockThemeExtreme): VideoThemeSource {
  const source =
    SOURCES.get(extreme) ??
    makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: "bar-race",
    });
  SOURCES.set(extreme, source);
  return source;
}

/** One frame's element, for a tree a test mounts or draws on its own. */
export function makeBarRaceElement({
  frame,
  input = barRaceDefaultInput,
  extreme = CLASSIC,
}: Readonly<BarRaceRenderOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: _getSourceFromExtreme(extreme),
    element: "none",
    children: createElement(StockGraphic, { preset: "bar-race", frame, input }),
  });
}

/** Draws one bar-race frame on its own. */
export function renderBarRace(options: Readonly<BarRaceRenderOptions>): string {
  return renderToStaticMarkup(makeBarRaceElement(options));
}

const { document } = new JSDOM("").window;

/** Markup as elements that can be searched. */
export function getElementFromMarkup(markup: string): Element {
  const container = document.createElement("main");
  container.innerHTML = markup;
  return container;
}

/** How strongly an element is painted, with every group around it. */
export function getPaintedOpacity(element: Element | null): number {
  return element
    ? Number(element.getAttribute("opacity") ?? 1) *
        getPaintedOpacity(element.parentElement)
    : 1;
}

/** Frames from one to another, both included. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, at) => {
    return from + at * step;
  });
}

/** The texts of a frame, without what only cuts or fills the bars. */
export function getDrawnTexts(markup: string): SvgTextElementEnvelope[] {
  return SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(
    markup
      .replace(/<(mask|pattern)\b.*?<\/\1>/gu, "")
      .replace(/ mask="[^"]*"/gu, "")
      .replace(/<svg\b[^>]*>/u, "<svg>"),
  );
}

/** The left edge of the column that names the bars and gives their values. */
export const CALLOUT_LEFT = 783;

/**
 * What a classic font paints of the room its text is measured in: letters
 * from 1 above the baseline to 0.3 below it, in shares of the type size. The
 * names in these tests are plain Arial and the values are figures.
 */
const CLASSIC_ROOM = 1.3;
const CLASSIC_NAME = { above: 0.215, below: 0.09 };
const CLASSIC_FIGURE = { above: 0.24, below: 0.29 };

/** The names and values beside the race with their ink, from the top down. */
export function getCalloutTexts(markup: string): SvgTextElementEnvelope[] {
  // Only the studio fonts are drawn letter by letter, with their real ink.
  const isClassic = !markup.includes("data-text-slot");
  return getDrawnTexts(markup)
    .map((drawn) => {
      const size = isClassic ? (drawn.bottom - drawn.top) / CLASSIC_ROOM : 0;
      const spare = /^\d+$/u.test(drawn.text) ? CLASSIC_FIGURE : CLASSIC_NAME;
      return {
        ...drawn,
        top: drawn.top + spare.above * size,
        bottom: drawn.bottom - spare.below * size,
      };
    })
    .filter(({ left, top, bottom }) => {
      return left >= CALLOUT_LEFT - 2 && top > 120 && bottom < 500;
    })
    .sort((first, second) => {
      return first.top - second.top;
    });
}
