import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { ProportionalSymbolArea } from "../ProportionalSymbolArea";
import { DEFAULT_INPUT, fixtures } from "../ProportionalSymbolArea.fixtures";
import { inputSchema, type Input } from "../ProportionalSymbolArea.schema";

const STAGE = makeCardStage<Input>({
  presetId: "proportional-symbol-area",
  Preset: ProportionalSymbolArea,
  inputSchema,
  typeSteps: ["xs", "2xl"],
});

/**
 * Draws the preset under every theme its tests use. The helpers that read
 * painted ink know no arcs, so an arc is drawn as the straight line below it.
 * Its circle is drawn and checked as well.
 */
export const areaStage = {
  ...STAGE,
  /** One frame with its arcs, to look at. */
  drawExact: STAGE.draw,
  /** One frame with straight lines for arcs, to measure. */
  draw: (options: Parameters<typeof STAGE.draw>[0]): string => {
    return STAGE.draw(options).replace(
      / A[\d.]+ [\d.]+ 0 0 1 ([\d.]+ [\d.]+) Z/g,
      " L$1 Z",
    );
  },
};

/** The default sites with other values. */
export function makeAreaInput(values: readonly [number, number]): Input {
  return {
    ...DEFAULT_INPUT,
    sites: DEFAULT_INPUT.sites.map((site, index) => {
      return { ...site, value: values[index] };
    }),
  };
}

const [SITE_A, SITE_B] = DEFAULT_INPUT.sites;

/** Inputs by what each one shows. */
export const AREA_INPUTS = {
  default: DEFAULT_INPUT,
  /** The smallest unit: a disc of one unit has no room for its value. */
  minimum: fixtures[1].input,
  /** Four sites of nine of the largest units, with the widest names. */
  dense: fixtures[2].input,
  /** 2 and 8, without the comparison. */
  changed: fixtures[3].input,
  nineToOne: makeAreaInput([1, 9]),
  /** The circle touches the edge of the map, so its tiles would leave it. */
  edgeTwo: {
    ...DEFAULT_INPUT,
    sites: [
      { ...SITE_A, value: 2, x: Math.sqrt(800 / Math.PI) / 4 },
      { ...SITE_B, value: 8 },
    ],
  },
  /** Four sites as close as they may stand, in a corner of the map. */
  close: {
    ...DEFAULT_INPUT,
    areaPerUnit: 900,
    sites: [
      { id: "a", label: "Site A", x: 13, y: 13, value: 9 },
      { id: "b", label: "Site B", x: 41.6, y: 13, value: 9 },
      { id: "c", label: "Site C", x: 13, y: 41.6, value: 9 },
      { id: "d", label: "Site D", x: 41.6, y: 41.6, value: 9 },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const AREA_INPUT_NAMES = Object.keys(AREA_INPUTS) as ReadonlyArray<
  keyof typeof AREA_INPUTS
>;
