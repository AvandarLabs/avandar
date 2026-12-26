import { propEq } from "@avandar/utils";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { CoordinateQualityTriage } from "../CoordinateQualityTriage";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../CoordinateQualityTriage.fixtures";
import { inputSchema, type Input } from "../CoordinateQualityTriage.schema";

type Row = Input["rows"][number];
type Coordinate = Row["latitude"];
type Attributes = Record<string, string>;
type TrayBox = Record<"left" | "top" | "right" | "bottom", number>;
/** What a row can come to, named as in the input's labels. */
export type Outcome = "plotted" | "missing" | "nonNumeric" | "range";

/** Draws the preset under every theme its tests use. */
export const triageStage = makeCardStage<Input>({
  presetId: "coordinate-quality-triage",
  Preset: CoordinateQualityTriage,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

/** Rows named a, b, c and so on, by latitude and longitude. */
function _getRows(
  pairs: ReadonlyArray<readonly [Coordinate, Coordinate]>,
): Row[] {
  return pairs.map(([latitude, longitude], index) => {
    return { id: "abcdef"[index], latitude, longitude };
  });
}

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const LONG = -179.123456;

/** Inputs by the story each one tells. */
export const TRIAGE_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  /** Both corners of the world, and every kind of error. */
  dense: _getFixture("dense"),
  /** Hidden values, with a name that every theme's font can write. */
  changed: JSON.parse(
    JSON.stringify(CHANGED_INPUT).replaceAll("界", "é"),
  ) as Input,
  /** Two rows at one place, a corner of the map. */
  samePlace: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      [-90, -180],
      [-90, -180],
      [120, 30],
    ]),
  },
  /** The same without values. */
  samePlaceHidden: {
    ...DEFAULT_INPUT,
    showValues: false,
    rows: _getRows([
      [-90, -180],
      [-90, -180],
      [120, 30],
    ]),
  },
  /** One tray gets every row. */
  sixInOneTray: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      [null, LONG],
      [LONG, null],
      [null, null],
      [null, "north"],
      ["179.123456", null],
      [null, 360],
    ]),
  },
  /** Five places and empty trays. */
  allValid: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      [20, 40],
      [-35, 150],
      [60, -110],
      [-12, -60],
      [48, 10],
    ]),
  },
  /** Six places that almost touch, the middle of the map among them. */
  cluster: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      [0, 0],
      [4, 6],
      [-4, 5],
      [3, -7],
      [-6, -4],
      [9, 1],
    ]),
  },
  /** Every corner of the map, twice the same one. */
  corners: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      [-90, 180],
      [90, -180],
      [90, 180],
      [-90, -180],
      [90, 180],
      [-90, 180],
    ]),
  },
  /** Rows that take turns between the map and the trays, back to front. */
  mixed: {
    ...DEFAULT_INPUT,
    rows: _getRows([
      ["north", 1],
      [80, 170],
      [91, 0],
      [80, 170],
      ["", 0],
      [null, 10],
    ]),
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const TRIAGE_NAMES = Object.keys(TRIAGE_INPUTS) as Array<
  keyof typeof TRIAGE_INPUTS
>;

/** The frame a row's key comes to rest on. */
export function getLanding(index: number): number {
  return 78 + 8 * index;
}

/** What a row should come to, worked out from its two values alone. */
export function getExpectedOutcome({ latitude, longitude }: Row): Outcome {
  if (latitude === null || longitude === null) {
    return "missing";
  }
  if (typeof latitude === "string" || typeof longitude === "string") {
    return "nonNumeric";
  }
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? "plotted"
    : "range";
}

/** The attributes of every element that has one of this name, in order. */
export function getMarked({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Attributes[] {
  return [...markup.matchAll(/<\w+[^>]*>/g)]
    .map(([tag]) => {
      return SvgFrames.getSvgAttributes(tag);
    })
    .filter((attributes) => {
      return attributes[name] !== undefined;
    });
}

/** The trays of a smooth theme from left to right. */
export function getTrays(
  markup: string,
): Array<{ outcome: Outcome } & TrayBox> {
  return getMarked({ markup, name: "data-tray-body" })
    .map((tray) => {
      const [x, y, width, height] = ["x", "y", "width", "height"].map((key) => {
        return Number(tray[key]);
      });
      const outcome = tray["data-tray-body"] as Outcome;
      return { outcome, left: x, top: y, right: x + width, bottom: y + height };
    })
    .sort((one, other) => {
      return one.left - other.left;
    });
}

/** The tally of each outcome: over the map, or in or at its own tray. */
export function getTallies(markup: string): Record<Outcome, number> {
  const tallies = getMarked({ markup, name: "data-outcome-count" }).map(
    (tally) => {
      return {
        x: Number(tally.x),
        y: Number(tally.y),
        count: Number(tally["data-outcome-count"]),
      };
    },
  );
  const trays = getTrays(markup).map(({ outcome, left, right }) => {
    const own = tallies.find(({ x, y }) => {
      return y > 400 && x > left && x <= right;
    });
    return [outcome, own?.count];
  });
  const plotted = tallies.find(({ y }) => {
    return y < 180;
  })?.count;
  return Object.fromEntries([["plotted", plotted], ...trays]);
}

/** The middles of the traveling keys of a smooth theme, by row ID. */
export function getKeys(
  markup: string,
): Record<string, { x: number; y: number }> {
  return Object.fromEntries(
    getMarked({ markup, name: "data-row-token" }).map((key) => {
      return [
        key["data-row-token"],
        { x: Number(key.cx), y: Number(key.cy) },
      ] as const;
    }),
  );
}
