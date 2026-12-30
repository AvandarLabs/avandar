import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { PopulationNormalizedMap } from "../PopulationNormalizedMap";
import { defaultInput, fixtures } from "../PopulationNormalizedMap.fixtures";
import { inputSchema } from "../PopulationNormalizedMap.schema";
import type { Input } from "../PopulationNormalizedMap.schema";

/** Draws the preset under every theme its tests use. */
export const mapStage = makeCardStage<Input>({
  presetId: "population-normalized-map",
  Preset: PopulationNormalizedMap,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl"],
});

const [west, east] = defaultInput.zones;

/** Inputs by the story each one tells. */
export const MAP_INPUTS = {
  default: defaultInput,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  smallerPopulation: {
    ...defaultInput,
    zones: [{ ...west, population: 20 }, east],
  },
  /** The longest unit line, with rates that take the most digits. */
  base1000: {
    ...defaultInput,
    zones: fixtures[2].input.zones.map((zone, index) => {
      return {
        ...zone,
        label: `Demo district ${index + 1}`,
        records: 11 + index,
        population: 77 + 9 * index,
      };
    }),
    rateBase: 1000,
    colorDomains: { countMaximum: 14, normalizedMaximum: 144.5 },
    copy: {
      ...defaultInput.copy,
      population: "residents counted in the same period",
      per: "for every",
    },
  },
} satisfies Record<string, Input>;
