import assert from "node:assert/strict";
import test from "node:test";
import {
  drawSignal,
  makeSignalStudy,
} from "../../../ContinuityComposite/__tests__/causalSignal.fixtures";
import { getResultTextFromRequest } from "./getResultTextFromRequest";
import type { ResolvedStockRequest } from "../../../../stock/contracts/stockRequestSchema/stockRequestSchema";

type PickerRequest = Extract<
  ResolvedStockRequest,
  { preset: "grouped-value-picker" }
>;
type Rule = PickerRequest["input"]["rule"];

/** The study's picture with other data, whole instead of cropped. */
function _drawPicture({
  rule,
  values,
}: Readonly<{ rule: Rule; values: ReadonlyArray<number | null> }>): {
  request: PickerRequest;
  painted: string;
  tile: string;
} {
  const handoff = makeSignalStudy({
    change: ({ diagrams: [, sum] }) => {
      Object.assign(sum.request.input, {
        rule,
        observations: values.map((value, index) => {
          return { id: `row-${index}`, value };
        }),
      });
      sum.detail = { x: 0, y: 0, width: 960, height: 600 };
    },
  });
  const [{ sum, tile }] = drawSignal({ handoff, frames: [480] });
  const { content } = handoff.plan.beats[1];
  if (content.kind !== "composite") {
    throw new Error("The study's interface beat is a composite");
  }
  return {
    request: content.diagrams[1].request as PickerRequest,
    painted: `|${sum!.words.join("|")}|`,
    tile: tile!.text,
  };
}

const KITS = [2, 4, 4, null];
const CASES: ReadonlyArray<{
  name: string;
  rule: Rule;
  values: ReadonlyArray<number | null>;
  text: string;
}> = [
  { name: "a sum", rule: "sum", values: KITS, text: "10 kits" },
  { name: "a sum of zero", rule: "sum", values: [3, -3], text: "0 kits" },
  { name: "a sum below zero", rule: "sum", values: [1, -4], text: "-3 kits" },
  {
    name: "a sum of decimals",
    rule: "sum",
    values: [0.1, 0.2],
    text: "0.3 kits",
  },
  {
    name: "a sum of decimals that cancel out",
    rule: "sum",
    values: [100, -99.9, -0.1],
    text: "0 kits",
  },
  { name: "a rounded mean", rule: "mean", values: KITS, text: "≈ 3.33 kits" },
  { name: "an exact mean", rule: "mean", values: [2, 4], text: "3 kits" },
  { name: "the least value", rule: "min", values: KITS, text: "2 kits" },
  { name: "the largest value", rule: "max", values: KITS, text: "4 kits" },
  { name: "the first value", rule: "first", values: KITS, text: "2 kits" },
  {
    name: "a first missing",
    rule: "first",
    values: [null, 4],
    text: "Missing",
  },
  {
    name: "the usual value",
    rule: "most-frequent",
    values: KITS,
    text: "4 kits",
  },
  { name: "a count", rule: "count", values: KITS, text: "3 observations" },
];

CASES.forEach(({ name, text, ...data }) => {
  test(`${name} reads as in its picture`, () => {
    const { request, painted, tile } = _drawPicture(data);
    assert.equal(getResultTextFromRequest(request), text);
    assert.equal(tile, `Illustrative total: ${text}`);
    const [amount, ...unit] = text.replace("≈ ", "≈_").split(" ");
    [amount.replace("_", " "), ...unit].forEach((words) => {
      assert.ok(painted.includes(`|${words}|`), `${words} in ${painted}`);
    });
  });
});

test("a picture without a calculation has no result", () => {
  const { content } = makeSignalStudy().plan.beats[1];
  assert.ok(content.kind === "composite");
  assert.equal(
    getResultTextFromRequest(content.diagrams[0].request),
    undefined,
  );
});
