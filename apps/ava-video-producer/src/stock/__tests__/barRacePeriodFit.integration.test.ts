import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";

test("Bar Race preserves both footer fit witnesses and names the overflowing descriptor", () => {
  const preset = "bar-race";
  const request = {
    preset,
    input: stockContracts[preset].defaultInput,
  } as const;
  const fitted = exerciseBatch01Paint(request, [], 150, "figtree-studio");
  assert.ok(fitted.report.ok);
  const layouts = Object.values(fitted.report.layouts);
  [
    ["periodTransition", "PERIOD 01 → 02"],
    ["periodFinal", "PERIOD 02"],
  ].forEach(([key, text]) => {
    const slotId = `displayCopy.${key}`;
    const layout = layouts.find((entry) => {
      return entry.slot.slotId === slotId;
    });
    assert.partialDeepStrictEqual(layout?.slot, {
      text,
      x: 896,
      y: 580,
      anchor: "end",
      fieldPath: ["displayCopy", key],
    });
  });
  assert.match(fitted.draw(), /aria-label="PERIOD 02"/u);
  const patch = {
    other: {
      video: { semantic: { text: { graphic: { detail: { size: 108 } } } } },
    },
  };
  const oversized = exerciseBatch01Paint(
    request,
    [patch],
    150,
    "figtree-studio",
  );
  assert.partialDeepStrictEqual(
    oversized.report.issues.find(
      propEq("slotId", "displayCopy.periodTransition"),
    ),
    { field: "input.displayCopy.periodTransition", reason: "word-overflow" },
  );
  // The transition is wider and remains a witness when the final label paints.
  assert.throws(
    oversized.draw,
    /\/displayCopy\.periodTransition: word-overflow/u,
  );
});
