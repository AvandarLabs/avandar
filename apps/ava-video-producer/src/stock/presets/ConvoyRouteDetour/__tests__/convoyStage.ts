import { propEq } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ConvoyRouteDetour } from "../ConvoyRouteDetour";
import {
  changedInput,
  DEFAULT_INPUT,
  DENSE_INPUT,
  fixtures,
} from "../ConvoyRouteDetour.fixtures";
import { inputSchema, type Input } from "../ConvoyRouteDetour.schema";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

/** The steps of the type scale that the labels stand for. */
export const TYPE_STEPS = ["xs", "md"] as const;

/** Draws the preset under every theme the convoy tests use. */
export const convoyStage = makePresetStage<Input>({
  presetId: "convoy-route-detour",
  Preset: ConvoyRouteDetour,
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
    // Numbers and names larger than the graphic, in every font.
    ...["classic", "avandar", "inter-studio"].map((themeId) => {
      return {
        name: `every-step-of-${themeId}-at-96`,
        themeId,
        patches: [
          {
            fontSizes: Object.fromEntries(
              TYPE_STEPS.map((step) => {
                return [step, "96px"];
              }),
            ),
          },
        ],
      };
    }),
    // A quiet line that a theme draws almost whole, and one drawn whole.
    ...[0.8, 1].map((ghost) => {
      return makeClassicTheme({
        name: `ghost-${ghost}`,
        semantic: { alpha: { ghost } },
      });
    }),
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

/** One theme for each distinct value read from the themes, Classic first. */
function _getDistinctThemes(read: (theme: ResolvedVideoTheme) => unknown) {
  const { themeNames, getTheme } = convoyStage;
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

function _getFixture(id: string): Input {
  const fixture = fixtures.find(propEq("id", id));
  if (!fixture) {
    throw new Error(`No convoy fixture is called ${id}.`);
  }
  return fixture.input;
}

/** The default roads seen in a mirror, so that everything drives left. */
const MIRRORED: Input = {
  ...DEFAULT_INPUT,
  routes: DEFAULT_INPUT.routes.map((route) => {
    return {
      ...route,
      points: route.points.map(({ x, y }) => {
        return { x: (10 - 10 * x) / 10, y };
      }),
    };
  }),
};

/** A closed road that drops straight down from the junction. */
const FALLING: Input = {
  ...DEFAULT_INPUT,
  routes: DEFAULT_INPUT.routes.map((route) => {
    return route.role === "blocked"
      ? {
          ...route,
          points: [
            { x: 0.1, y: 0.5 },
            { x: 0.35, y: 0.5 },
            { x: 0.35, y: 0.8 },
            { x: 0.9, y: 0.5 },
          ],
        }
      : route;
  }),
};

/** The roads of one role in place of the default ones. */
export function getInputWithRoads(
  roads: Readonly<
    Record<"blocked" | "detour", ReadonlyArray<[number, number]>>
  >,
): Input {
  return {
    ...DEFAULT_INPUT,
    routes: DEFAULT_INPUT.routes.map((route) => {
      return {
        ...route,
        points: roads[route.role].map(([x, y]) => {
          return { x, y };
        }),
      };
    }),
  };
}

/**
 * The way in slopes gently down from the right, so that the keeper's usual
 * spot is clear of the road and not of the vehicle on it.
 */
const SLOPING = getInputWithRoads({
  blocked: [
    [0.9, 0.5],
    [0.65, 0.5],
    [0.4, 0.9],
    [0.2, 0.4],
  ],
  detour: [
    [0.9, 0.5],
    [0.65, 0.5],
    [0.5, 0.25],
    [0.2, 0.4],
  ],
});

/** The closed road comes up from right below the destination, undriven. */
const RISING = getInputWithRoads({
  blocked: [
    [0.1, 0.5],
    [0.35, 0.5],
    [0.8, 0.9],
    [0.8, 0.4],
  ],
  detour: [
    [0.1, 0.5],
    [0.35, 0.5],
    [0.5, 0.4],
    [0.8, 0.4],
  ],
});

/** The closed road comes down past the gate's right side, undriven. */
const DESCENDING = getInputWithRoads({
  blocked: [
    [0.1, 0.5],
    [0.35, 0.5],
    [0.9, 0.2],
    [0.8, 0.5],
  ],
  detour: [
    [0.1, 0.5],
    [0.35, 0.5],
    [0.5, 0.8],
    [0.8, 0.5],
  ],
});

/** Shipped and derived inputs by the journey each one makes. */
export const CONVOY_INPUTS = {
  default: DEFAULT_INPUT,
  cargoBike: changedInput,
  dense: DENSE_INPUT,
  mirrored: MIRRORED,
  falling: FALLING,
  sloping: SLOPING,
  rising: RISING,
  descending: DESCENDING,
  returning: _getFixture("later-obstruction"),
  crossing: _getFixture("prefix-crossing"),
  repeated: _getFixture("repeated-nonzero-waypoints"),
  lastSegment: _getFixture("last-allowed-segment"),
  stationary: _getFixture("stationary-closure"),
} satisfies Record<string, Input>;

/** What one frame shows of the vehicle, in stage units. */
export type VehicleReading = { x: number; y: number; phase: string };

/** Where the vehicle is and what it is doing. */
export function getVehicleFromMarkup(markup: string): VehicleReading {
  const [, phase, x, y] =
    markup.match(
      /data-vehicle="[^"]+" data-phase="([^"]+)"[^>]*transform="translate\(([^ ]+) ([^)]+)\)"/,
    ) ?? [];
  return { x: Number(x), y: Number(y), phase };
}

/**
 * The floor of the truck's cabin from back to front, as drawn. It tells which
 * way the vehicle faces, how it tilts, and that its wheels are under it.
 */
export function getVehicleBodyFromMarkup(markup: string): number[][] {
  const vehicle = markup.slice(markup.indexOf("data-vehicle="));
  const [, d = ""] = vehicle.match(/ d="([^"]*)"/) ?? [];
  return [...d.matchAll(/[ML]([-\d.e]+) ([-\d.e]+)/g)].map(([, x, y]) => {
    return [Number(x), Number(y)];
  });
}

/**
 * The opacity of the alternate road's line. A hand-drawn one has it on the
 * group right around its path.
 */
export function getAlternateOpacity(markup: string): number {
  const [tags = ""] =
    markup.match(/(<g[^>]*data-rough-shape[^>]*>)?<[^>]*data-road="detour"/) ??
    [];
  const [, value = "1"] = tags.match(/stroke-opacity="([^"]*)"/) ?? [];
  return Number(value);
}

/** The gate's posts and arm. */
export function getGatePath(markup: string): string {
  const gate = markup.slice(markup.indexOf('data-gate="arrival"'));
  return (gate.match(/ d="([^"]*)"/) ?? ["", ""])[1];
}
