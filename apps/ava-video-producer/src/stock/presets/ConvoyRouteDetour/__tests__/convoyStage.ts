import { propEq } from "@avandar/utils";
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

/** Draws the preset under every theme the convoy tests use. */
export const convoyStage = makePresetStage<Input>({
  presetId: "convoy-route-detour",
  Preset: ConvoyRouteDetour,
  inputSchema,
  themes: [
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

/** Shipped and derived inputs by the journey each one makes. */
export const CONVOY_INPUTS = {
  default: DEFAULT_INPUT,
  cargoBike: changedInput,
  dense: DENSE_INPUT,
  mirrored: MIRRORED,
  returning: _getFixture("later-obstruction"),
  crossing: _getFixture("prefix-crossing"),
  repeated: _getFixture("repeated-nonzero-waypoints"),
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

/** The opacity of the alternate road's line, with its surrounding groups. */
export function getAlternateOpacity(markup: string): number {
  const [tag = ""] = markup.match(/<[^>]*data-road="detour"[^>]*>/) ?? [];
  const [, value = "1"] = tag.match(/stroke-opacity="([^"]*)"/) ?? [];
  return Number(value);
}

/** The gate's posts and arm. */
export function getGatePath(markup: string): string {
  const gate = markup.slice(markup.indexOf('data-gate="arrival"'));
  return (gate.match(/ d="([^"]*)"/) ?? ["", ""])[1];
}
