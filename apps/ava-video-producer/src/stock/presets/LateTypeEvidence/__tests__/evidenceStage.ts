import { propEq } from "@avandar/utils";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { LateTypeEvidence } from "../LateTypeEvidence";
import { DEFAULT_INPUT, fixtures } from "../LateTypeEvidence.fixtures";
import { inputSchema, type Input } from "../LateTypeEvidence.schema";

/** Draws the preset under every theme its tests use. */
export const evidenceStage = makeCardStage<Input>({
  presetId: "late-type-evidence",
  Preset: LateTypeEvidence,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Inputs by the story each one tells. */
export const EVIDENCE_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  widenHidden: { ...DEFAULT_INPUT, showOriginalStrings: false },
  holdShown: { ...DEFAULT_INPUT, policy: "hold-for-review" },
  denseHold: {
    ..._getFixture("dense"),
    policy: "hold-for-review",
    showOriginalStrings: false,
  },
  /** Every form that a careless import would rewrite. */
  exactForms: {
    ...DEFAULT_INPUT,
    values: ["-0", "00.80", "+0", "12.", "007", " N/A  "],
  },
  exactFormsHidden: {
    ...DEFAULT_INPUT,
    values: ["-0", "00.80", "+0", "12.", "007", " N/A  "],
    showOriginalStrings: false,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at every one of them. */
export const EVIDENCE_INPUT_NAMES = Object.keys(EVIDENCE_INPUTS) as Array<
  keyof typeof EVIDENCE_INPUTS
>;

/** One exact value as a frame paints it, in the source or as a copy. */
export type PaintedValue = {
  value: string;
  isCopy: boolean;
  /** The product of its own and all surrounding opacities. */
  opacity: number;
  x: number;
  y: number;
};

type Open = {
  tag: string;
  opacity: number;
  isCopy: boolean;
  scale: number;
  x: number;
  y: number;
};

const ROOT: Open = {
  tag: "root",
  opacity: 1,
  isCopy: false,
  scale: 1,
  x: 0,
  y: 0,
};

type Attributes = ReturnType<typeof SvgFrames.getSvgAttributes>;

/** An element as it stands on the stage, inside everything around it. */
function _getOpenElement({
  parent,
  tag,
  attributes,
}: Readonly<{ parent: Open; tag: string; attributes: Attributes }>): Open {
  const transform = attributes.transform ?? "";
  const [, dx = "0", dy = "0"] =
    transform.match(/translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/) ?? [];
  const [, scale = "1"] = transform.match(/scale\(([-\d.e]+)\)/) ?? [];
  return {
    tag,
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    isCopy: parent.isCopy || attributes["data-output-value"] !== undefined,
    scale: parent.scale * Number(scale),
    x: parent.x + parent.scale * Number(dx),
    y: parent.y + parent.scale * Number(dy),
  };
}

function _getValueInElement({
  element: { tag, isCopy, opacity, scale, x, y },
  attributes,
}: Readonly<{ element: Open; attributes: Attributes }>): PaintedValue[] {
  const value = attributes["data-literal-value"];
  return tag === "text" && value !== undefined
    ? [
        {
          value,
          isCopy,
          opacity,
          x: x + scale * Number(attributes.x),
          y: y + scale * Number(attributes.y),
        },
      ]
    : [];
}

/** The exact values of a frame in paint order, with how much is there. */
export function getPaintedValues(markup: string): PaintedValue[] {
  return [...markup.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)].reduce<{
    open: Open[];
    values: PaintedValue[];
  }>(
    ({ open, values }, [token, closing, tag, , selfClosing]) => {
      if (closing) {
        return { open: open.slice(0, -1), values };
      }
      const parent = open[open.length - 1];
      const attributes = SvgFrames.getSvgAttributes(token);
      const element = _getOpenElement({ parent, tag, attributes });
      return {
        open: selfClosing ? open : [...open, element],
        values: [...values, ..._getValueInElement({ element, attributes })],
      };
    },
    { open: [ROOT], values: [] },
  ).values;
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
  "anticipating-reveal",
];
