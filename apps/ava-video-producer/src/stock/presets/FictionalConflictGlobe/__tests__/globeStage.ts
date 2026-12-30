import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { FictionalConflictGlobe } from "../FictionalConflictGlobe";
import {
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../FictionalConflictGlobe.fixtures";
import { inputSchema, type Input } from "../FictionalConflictGlobe.schema";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

/** The steps of the type scale that the labels stand for. */
export const TYPE_STEPS = ["3xs", "xs", "md", "6xl"] as const;

/** Draws the preset under every theme the globe tests use. */
export const globeStage = makePresetStage<Input>({
  presetId: "fictional-conflict-globe",
  Preset: FictionalConflictGlobe,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: TYPE_STEPS }),
    ...[12, 20].map((size) => {
      return {
        name: `every-step-at-${size}`,
        themeId: "classic",
        patches: [
          {
            fontSizes: Object.fromEntries(
              TYPE_STEPS.map((step) => {
                return [step, `${size}px`];
              }),
            ),
          },
        ],
      };
    }),
    // Letters further apart than their own height, and as far as a font with
    // measured glyphs leaves a label its lines.
    ...[
      { themeId: "classic", letterSpacing: 1.5 },
      { themeId: "inter-studio", letterSpacing: 0.6 },
    ].map(({ themeId, letterSpacing }) => {
      return {
        name: `loosest-tracking-${themeId}`,
        themeId,
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { letterSpacing } } } },
              },
            },
          },
        ],
      };
    }),
    // Every quiet color is brighter than the text it is meant to step behind,
    // on a dark ground and, as dark as that text, on a light one.
    makeClassicTheme({
      name: "bright-quiet-colors",
      semantic: { color: { textMuted: "#ffffff", inactive: "#ffffff" } },
    }),
    makeClassicTheme({
      name: "dark-quiet-colors",
      semantic: {
        color: {
          ground: "#ffffff",
          text: "#333333",
          textMuted: "#000000",
          inactive: "#000000",
        },
        text: { graphic: { data: { color: "#333333" } } },
      },
    }),
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

/** One theme for each distinct value read from the themes, Classic first. */
function _getDistinctThemes(read: (theme: ResolvedVideoTheme) => unknown) {
  const { themeNames, getTheme } = globeStage;
  const values = themeNames.map((name) => {
    return JSON.stringify(read(getTheme(name)));
  });
  return themeNames.filter((_name, index) => {
    return values.indexOf(values[index]) === index;
  });
}

/** One theme for every way a theme can time the preset. */
export const TIMING_THEMES = _getDistinctThemes(({ semantic }) => {
  return semantic.motion;
});

/** One theme for every way a theme can paint a settled frame. */
export const PAINT_THEMES = _getDistinctThemes(({ semantic, atomic }) => {
  return { semantic: { ...semantic, motion: undefined }, atomic };
});

function _makeCases(
  places: ReadonlyArray<readonly [latitude: number, longitude: number]>,
): Input {
  return {
    ...DEFAULT_INPUT,
    incidents: places.map(([latitude, longitude], index) => {
      return {
        id: `case-${index + 1}`,
        label: `Situation ${index + 1}`,
        latitude,
        longitude,
      };
    }),
  };
}

/** Shipped and derived inputs by what makes each one hard to label. */
export const GLOBE_INPUTS = {
  default: DEFAULT_INPUT,
  dateline: changedInput,
  dense: fixtures[2].input,
  withoutLabels: fixtures[4].input,
  fourAtOnePlace: _makeCases([
    [0, 85],
    [0, 85],
    [0, 85],
    [0, 85],
  ]),
  // So close along the edge of the final view that a chip finds no room.
  crowdedLimb: _makeCases([
    [6, 165],
    [0, 166],
    [-6, 165],
    [-12, 166],
  ]),
  // One that starts in view, and two that come into view at one place.
  arrivingTogether: _makeCases([
    [30, 20],
    [10, 158],
    [10, 158],
  ]),
  // Two pairs whose marks almost touch.
  closePairs: _makeCases([
    [10, 80],
    [14, 83],
    [-20, 100],
    [-24, 98],
  ]),
} satisfies Record<string, Input>;

/** A mark as it is placed on the globe. */
export type MarkReading = { id: string; x: number; y: number };

/** The marks on the front of the globe in list order. */
export function getMarksFromMarkup(markup: string): MarkReading[] {
  return [
    ...markup.matchAll(
      /data-incident-id="([^"]*)" data-x="([^"]*)" data-y="([^"]*)"/g,
    ),
  ].map(([, id, x, y]) => {
    return { id, x: Number(x), y: Number(y) };
  });
}

/** Every value one data attribute has in a frame, in painted order. */
export function getDataValues(markup: string, name: string): string[] {
  return [...markup.matchAll(new RegExp(`${name}="([^"]*)"`, "g"))].map(
    ([, value]) => {
      return value;
    },
  );
}

/** The longitude at the center of the view. */
export function getLongitudeFromMarkup(markup: string): number {
  const [globe] = markup.match(/<g[^>]*data-globe="world"[^>]*>/) ?? [""];
  return SvgAttributes.getNumberFromMarkup({
    attributes: globe,
    name: "data-longitude",
  });
}
