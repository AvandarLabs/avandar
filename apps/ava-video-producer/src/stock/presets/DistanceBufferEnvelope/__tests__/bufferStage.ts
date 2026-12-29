import { propEq } from "@avandar/utils";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { DistanceBufferEnvelope } from "../DistanceBufferEnvelope";
import { DEFAULT_INPUT, fixtures } from "../DistanceBufferEnvelope.fixtures";
import { inputSchema, type Input } from "../DistanceBufferEnvelope.schema";

/** Draws the preset under every theme its tests use. */
export const bufferStage = makeCardStage<Input>({
  presetId: "distance-buffer-envelope",
  Preset: DistanceBufferEnvelope,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

type Place = readonly [x: number, y: number];

/** The default input with its locations somewhere else. */
export function makeInputFromPlaces({
  places,
  ...changes
}: Readonly<
  Partial<Omit<Input, "locations">> & { places: readonly Place[] }
>): Input {
  return {
    ...DEFAULT_INPUT,
    ...changes,
    locations: places.map(([x, y], index) => {
      return { id: `p${index}`, label: `Place ${index + 1}`, x, y };
    }),
  };
}

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Inputs by the story each one tells. */
export const BUFFER_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  noneInside: makeInputFromPlaces({
    places: [
      [10, 12],
      [90, 50],
      [22, 88],
    ],
  }),
  twoPoints: makeInputFromPlaces({
    places: [
      [35, 60],
      [88, 20],
    ],
  }),
  sixSpread: makeInputFromPlaces({
    places: [
      [30, 45],
      [45, 30],
      [62, 35],
      [70, 58],
      [52, 72],
      [34, 64],
    ],
  }),
  /** Six in one place, and it is not the origin. */
  sixTogether: makeInputFromPlaces({
    places: Array.from({ length: 6 }, () => {
      return [62, 60] as const;
    }),
  }),
  /** Another point lies on the straight way out of the second one. */
  onTheWay: makeInputFromPlaces({
    places: [
      [70, 40],
      [35, 58],
      [56, 47],
    ],
  }),
  corner: makeInputFromPlaces({
    origin: { ...DEFAULT_INPUT.origin, x: 20, y: 20 },
    radiusUnits: 20,
    places: [
      [0, 20],
      [20, 0],
      [100, 100],
      [0, 100],
      [100, 0],
    ],
  }),
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at every one of them. */
export const BUFFER_INPUT_NAMES = Object.keys(BUFFER_INPUTS) as Array<
  keyof typeof BUFFER_INPUTS
>;

/** The middle of every location in the plot. */
export function getCenters({
  locations,
}: Readonly<Input>): Array<{ x: number; y: number }> {
  return locations.map(({ x, y }) => {
    return { x: 48 + 3.6 * x, y: 190 + 3.6 * y };
  });
}

/** The indices of the locations in the circle, by the rule itself. */
export function getInsideIndices(input: Readonly<Input>): number[] {
  return input.locations.flatMap(({ x, y }, index) => {
    const squared = (x - input.origin.x) ** 2 + (y - input.origin.y) ** 2;
    // The square of a tiny radius is still far above rounding.
    return squared <= input.radiusUnits ** 2 * (1 + 1e-12) ? [index] : [];
  });
}

/** The painted marks of a frame that carry one of these names. */
export function getInks({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[mark] !== undefined;
  });
}

/** One copy on its way to the result, or one that has arrived. */
export type Copy = { id: string; x: number; y: number; r: number };

/** The copies of a frame, in the order they are painted. */
export function getCopies(markup: string): Copy[] {
  return [...markup.matchAll(/<circle[^>]*data-ledger-token="[^>]*>/g)].map(
    ([tag]) => {
      const attributes = SvgFrames.getSvgAttributes(tag);
      return {
        id: attributes["data-ledger-token"],
        x: Number(attributes.cx),
        y: Number(attributes.cy),
        r: Number(attributes.r),
      };
    },
  );
}

/** The count a frame paints and how much of it is there. */
export function getCount(
  markup: string,
): { label: string; opacity: number } | undefined {
  return listWordOpacities(markup).find(({ label }) => {
    return /^\d+\/\d+$/.test(label);
  });
}

/** Classic and the themes with the slowest, quickest and wildest motion. */
export const FEW_THEMES = [
  "classic",
  "avandar",
  "slowest-everything",
  "fast-tempo",
  "zero-tempo-and-stagger",
  "reversing-travel",
  "overshooting-travel",
  "anticipating-travel",
];
