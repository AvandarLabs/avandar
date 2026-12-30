import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { ChoroplethClassBreaks } from "../ChoroplethClassBreaks";
import { DEFAULT_INPUT, fixtures } from "../ChoroplethClassBreaks.fixtures";
import { inputSchema } from "../ChoroplethClassBreaks.schema";
import type { Input } from "../ChoroplethClassBreaks.schema";

/** Draws the preset under every theme its tests use. */
export const classBreakStage = makeCardStage<Input>({
  presetId: "choropleth-class-breaks",
  Preset: ChoroplethClassBreaks,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl", "2xl"],
});

function _makeZones(values: ReadonlyArray<number | null>): Input["zones"] {
  return values.map((value, index) => {
    const id = "abcdef"[index];
    return { id, label: `Zone ${id.toUpperCase()}`, value };
  });
}

function _makeSchemes(breaks: readonly [number, number]): Input["schemes"] {
  return DEFAULT_INPUT.schemes.map((scheme, index) => {
    return { ...scheme, breaks: [0, breaks[index], 10] };
  });
}

/** Inputs by what each one shows. */
export const CLASS_BREAK_INPUTS = {
  default: DEFAULT_INPUT,
  /** Three zones, one without a name, and no points on the ruler. */
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  /** The same border twice, and no points on the ruler. */
  changed: fixtures[3].input,
  /** The border goes up instead of down. */
  rising: { ...DEFAULT_INPUT, schemes: _makeSchemes([3, 5]) },
  /** Values close to the border, two of them equal. */
  closeValues: {
    ...DEFAULT_INPUT,
    zones: _makeZones([3.99, 4, 4.01, 4, null]),
    schemes: _makeSchemes([4.02, 3.98]),
  },
  /** Borders with more decimals than their way needs. */
  decimals: {
    ...DEFAULT_INPUT,
    zones: _makeZones([12.5, 50, 88, null]),
    schemes: [
      { label: "Two thirds", breaks: [0, 66.67, 100] },
      { label: "One third", breaks: [0, 33.33, 100] },
    ],
  },
  /** One zone with data, on the last end of the scale. */
  oneValue: { ...DEFAULT_INPUT, zones: _makeZones([null, 10, null, null]) },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const CLASS_BREAK_INPUT_NAMES = Object.keys(
  CLASS_BREAK_INPUTS,
) as ReadonlyArray<keyof typeof CLASS_BREAK_INPUTS>;

/** Values of one `data-*` mark, in the order they are painted. */
export function getMarkValues({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): string[] {
  return [...markup.matchAll(new RegExp(` data-${name}="([^"]*)"`, "g"))].map(
    ([, value]) => {
      return value;
    },
  );
}

/** One attribute of every element that carries a `data-*` mark. */
export function getMarkAttributes({
  markup,
  name,
  attribute,
}: Readonly<{ markup: string; name: string; attribute: string }>): string[] {
  const tags = markup.match(new RegExp(`<[^>]* data-${name}="[^>]*>`, "g"));
  return (tags ?? []).map((tag) => {
    return tag.match(new RegExp(` ${attribute}="([^"]*)"`))?.[1] ?? "";
  });
}
