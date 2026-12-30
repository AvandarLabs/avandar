import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StormwaterStorageSpill } from "../StormwaterStorageSpill";
import { stormwaterStorageSpillContract } from "../StormwaterStorageSpill.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../StormwaterStorageSpill.fixtures";
import { inputSchema, type Input } from "../StormwaterStorageSpill.schema";
import type { PresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";

/**
 * Rendered markup with each marked sketch-aware shape read as one element.
 * `SketchedShape` draws its plain shape inside a group that carries the
 * shape's markers (`data-*`, `aria-label`, `transform`), so the group's
 * attributes move onto the shape these assertions read.
 */
function _joinMarkedShapes(markup: string): string {
  return markup.replace(
    /<g((?:\s+(?:data-[\w-]+|aria-label|transform)="[^"]*")+)><(path|line|circle|rect|ellipse)\b([^>]*)><\/\2><\/g>/g,
    "<$2$1$3></$2>",
  );
}

/** Render available to stormwater storage spill tests. */
function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(
        "svg",
        {},
        createElement(StormwaterStorageSpill, {
          frame,
          input,
          accent: "#78d4bc",
          id: "test",
        }),
      ),
    ),
  );
}

/** The amounts from the frame on which each one is known. */
const AMOUNT_CUES = [
  { destination: "infiltration", cue: 80 },
  { destination: "detained", cue: 84 },
  { destination: "discharge", cue: 80 },
  { destination: "overflow", cue: 106 },
] as const;

/** Returns visible texts. */
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  const incoming = input.event.incomingM3;
  const infiltration = input.event.infiltratedM3;
  const discharge = input.event.dischargedM3;
  const detained = Math.min(
    input.detentionCapacityM3,
    incoming - (infiltration + discharge),
  );
  const overflow = incoming - (infiltration + discharge) - detained;
  const amounts = { infiltration, detained, discharge, overflow };
  // The equation names the amounts in the order of the captions.
  const terms =
    input.overflowSide === "left"
      ? [overflow, infiltration, detained, discharge]
      : [infiltration, detained, discharge, overflow];
  return [
    ...Object.values(input.boundary),
    ...Object.values(input.decision),
    input.copy.inflow,
    input.copy.capacity,
    `${input.detentionCapacityM3} ${input.copy.unit}`,
    input.copy.infiltration,
    input.copy.discharge,
    input.copy.detained,
    input.copy.overflow,
    ...AMOUNT_CUES.flatMap(({ destination, cue }) => {
      return frame >= cue ? [`${amounts[destination]} ${input.copy.unit}`] : [];
    }),
    ...(input.showBalance && frame >= 114
      ? [String(incoming), "=", ...terms.map(String), "+", input.copy.unit]
      : []),
    input.copy.disclaimer,
  ];
}

/** Options available to stormwater storage spill tests. */
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: stormwaterStorageSpillContract,
  render: _render,
  excludedTextFields: [
    "id",
    "initialHostId",
    "finalHostId",
    "zoneId",
    "kind",
    "route",
    "stage",
    "assemblyShape",
    "overflowSide",
    "emptyHostState",
  ],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
} satisfies PresetAssertions<Input>;

/** Everything painted of the spill, or nothing while no water spills. */
function _getSpillContent(markup: string): string {
  return markup.match(/<g data-crest="physical">(.*?)<\/g>/)![1];
}
export { _render, _getVisibleTexts, _getSpillContent, options };
