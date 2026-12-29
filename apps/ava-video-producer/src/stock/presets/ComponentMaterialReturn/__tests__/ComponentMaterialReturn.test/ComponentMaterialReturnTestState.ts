import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { ComponentMaterialReturn } from "../../ComponentMaterialReturn";
import { componentMaterialReturnContract } from "../../ComponentMaterialReturn.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../ComponentMaterialReturn.fixtures";
import { inputSchema, type Input } from "../../ComponentMaterialReturn.schema";
import { getGrips, getPartNames, getPartSize } from "./partExpectations";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>) {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(ComponentMaterialReturn, {
        frame,
        input,
        accent: "#78d4bc",
        id: "test",
      }),
    ),
  );
}

/** The bench, from the lane of a carried part down to the floor. */
const BENCH = { left: 81, right: 879, top: 150, bottom: 284 };

type GetOperatorPartSampleResult = {
  index: number;
  handX: number;
  handY: number;
  parts: string[];
  selected: string;
};

type AssertPartsAcrossFramesOptions = Readonly<{
  input: Input;
  items: ReadonlyArray<{ massKg: number }>;
  initial: string;
}>;

type GetMaterialMassTotalsResult = {
  returned: number;
  replacement: number;
  recycle: number;
  residue: number;
  assembled: number;
};

function _getOperatorPartSample({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): GetOperatorPartSampleResult {
  const markup = _render({ frame: frame, input: input });
  const hand = SvgAttributes.fromMarker({ markup, marker: "hand" });
  const index = SvgAttributes.getNumberFromMarkup({
    attributes: hand,
    name: "data-active-part",
  });
  const parts = [...markup.matchAll(/<rect[^>]*data-part="\d+"[^>]*>/g)].map(
    (match) => {
      return match[0];
    },
  );
  const selected = parts[index];
  const handX = SvgAttributes.getNumberFromMarkup({
    attributes: hand,
    name: "cx",
  });
  const handY = SvgAttributes.getNumberFromMarkup({
    attributes: hand,
    name: "cy",
  });
  return { index, handX, handY, parts, selected };
}

function _assertPartsAcrossFrames({
  input,
  items,
  initial,
}: AssertPartsAcrossFramesOptions): void {
  const grips = getGrips(input);
  const { width, height } = getPartSize(input);
  Array.from(
    { length: Math.max(0, Math.floor((120 - 24) / 0.5) + 1) },
    (_, sampleIndex) => {
      return 24 + sampleIndex * 0.5;
    },
  ).forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    const parts = [...markup.matchAll(/<rect[^>]*data-part="\d+"[^>]*>/g)].map(
      (match) => {
        return match[0];
      },
    );
    assert.equal(parts.length, items.length);
    parts.forEach((part, index) => {
      const { massKg } = items[index];
      _assertPartMassAndSize({ part, massKg, width, height });
      _assertPartOverBench({ part, width, height });
      if (frame <= grips[index]) {
        assert.equal(
          part,
          initial.match(new RegExp(`<rect[^>]*data-part="${index}"[^>]*>`))![0],
        );
      }
    });
  });
}

function _assertPartOverBench({
  part,
  width,
  height,
}: Readonly<{ part: string; width: number; height: number }>): void {
  const [x, y] = ["x", "y"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: part, name });
  });
  assert.ok(x >= BENCH.left && x + width <= BENCH.right);
  assert.ok(y >= BENCH.top && y + height <= BENCH.bottom);
}

function _assertPartMassAndSize({
  part,
  massKg,
  width,
  height,
}: Readonly<{
  part: string;
  massKg: number;
  width: number;
  height: number;
}>): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: part,
      name: "data-mass",
    }),
    massKg,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: part,
      name: "width",
    }),
    width,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: part,
      name: "height",
    }),
    height,
  );
}

function _getMaterialMassTotals(
  input: Readonly<Input>,
): GetMaterialMassTotalsResult {
  const returned = input.parts.reduce((sum, part) => {
    return sum + part.massKg;
  }, 0);
  const replacement = input.replacementInputs.reduce((sum, part) => {
    return sum + part.massKg;
  }, 0);
  const recycle = input.parts
    .filter(propEq("route", "recycle"))
    .reduce((sum, part) => {
      return sum + part.massKg;
    }, 0);
  const residue = input.parts
    .filter(propEq("route", "residue"))
    .reduce((sum, part) => {
      return sum + part.massKg;
    }, 0);
  const assembled =
    input.parts
      .filter((part) => {
        return part.route === "reuse" || part.route === "repair";
      })
      .reduce((sum, part) => {
        return sum + part.massKg;
      }, 0) + replacement;
  return { returned, replacement, recycle, residue, assembled };
}

type AssertTheOperatorGripsEachSelectedXYOptions = Readonly<{
  parts: Array<RegExpMatchArray[][number][number]>;
  index: ReturnType<typeof SvgAttributes.getNumberFromMarkup>;
  handX: ReturnType<typeof SvgAttributes.getNumberFromMarkup>;
  handY: ReturnType<typeof SvgAttributes.getNumberFromMarkup>;
  frame: number[][number];
  input: Input;
}>;

function _assertWholePartsFollowTheirDeclaredDataOutputShell({
  input,
  assembled,
}: Readonly<{
  input: (typeof fixtures)[number]["input"];
  assembled: number;
}>): void {
  assert.equal(
    _render({ frame: 150, input: input }).includes("data-output-shell="),
    assembled > 0,
  );
}

function _assertWholePartsFollowTheirDeclaredDataQuantity({
  input,
  assembled,
}: Readonly<{
  input: (typeof fixtures)[number]["input"];
  assembled: number;
}>): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: SvgAttributes.fromMarker({
        markup: _render({ frame: 150, input: input }),
        marker: "assembled",
      }),
      name: "data-quantity",
    }),
    assembled,
  );
}

function _assertTheOperatorGripsEachSelectedY({
  handY,
  selected,
}: Readonly<{
  handY: ReturnType<typeof SvgAttributes.getNumberFromMarkup>;
  selected: Array<RegExpMatchArray[][number][number]>[number];
}>): void {
  assert.equal(
    handY,
    SvgAttributes.getNumberFromMarkup({
      attributes: selected,
      name: "y",
    }),
  );
}

function _assertTheOperatorGripsEachSelectedXY({
  parts,
  index,
  handX,
  handY,
  frame,
  input,
}: AssertTheOperatorGripsEachSelectedXYOptions): void {
  const { width, height } = getPartSize(input);
  const grips = getGrips(input);
  parts.forEach((part, partIndex) => {
    const isNext = partIndex === index + 1 && grips[partIndex] - frame < 0.3;
    if (partIndex === index || isNext) {
      return;
    }
    const left =
      SvgAttributes.getNumberFromMarkup({ attributes: part, name: "x" }) - 0.5;
    const top =
      SvgAttributes.getNumberFromMarkup({ attributes: part, name: "y" }) - 0.5;
    assert.ok(
      handX + 10 <= left ||
        handX - 10 >= left + width + 1 ||
        handY + 3 <= top ||
        handY - 48 >= top + height + 1,
      `actor intersects part ${partIndex} at ${frame} for ${input.assemblyShape}`,
    );
  });
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>) {
  const { returned, replacement, recycle, residue, assembled } =
    _getMaterialMassTotals(input);
  return [
    ...Object.values(input.decision),
    input.copy.reuse,
    input.copy.repair,
    input.copy.returned,
    input.copy.output,
    input.copy.recycle,
    input.copy.residue,
    input.copy.replacement,
    ...getPartNames(input),
    ...(input.showMassEquation && frame >= 116
      ? [
          `${returned} + ${replacement} = ${assembled} + ${recycle} + ${residue} ${input.copy.unit}`,
        ]
      : []),
    input.copy.disclaimer,
  ];
}

const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: componentMaterialReturnContract,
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
/** Shared data and assertions for the ComponentMaterialReturn tests. */
export const ComponentMaterialReturnTestState = {
  /** Renders the selected component return frame as SVG markup. */
  render: _render,
  /** Returns hand position and selected part geometry for a rendered frame. */
  getOperatorPartSample: _getOperatorPartSample,
  /**
   * Asserts part mass, size, bounds, and initial holds across sampled frames.
   */
  assertPartsAcrossFrames: _assertPartsAcrossFrames,
  /**
   * Asserts an output shell appears only when assembled quantity is positive.
   */
  assertWholePartsFollowTheirDeclaredDataOutputShell:
    _assertWholePartsFollowTheirDeclaredDataOutputShell,
  /** Asserts the rendered assembled quantity matches its expected value. */
  assertWholePartsFollowTheirDeclaredDataQuantity:
    _assertWholePartsFollowTheirDeclaredDataQuantity,
  /** Asserts the operator hand meets the selected part vertically. */
  assertTheOperatorGripsEachSelectedY: _assertTheOperatorGripsEachSelectedY,
  /** Asserts the operator avoids parts outside the active handoff. */
  assertTheOperatorGripsEachSelectedXY: _assertTheOperatorGripsEachSelectedXY,
  /**
   * Contract, fixtures, and rendering callbacks for stock preset assertions.
   */
  options,
};
