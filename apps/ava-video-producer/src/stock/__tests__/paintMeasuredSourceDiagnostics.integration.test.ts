import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { stockContracts } from "../registry/stockContracts";
import { createGraphicTextPatch } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { StockRequest } from "../contracts/StockContract.types";

type Witness = {
  request: StockRequest;
  slotId: string;
  field: string;
  copy: string;
};

const aquifer = stockContracts["aquifer-allocation-balance"].defaultInput;
const teacher = stockContracts["teacher-learning-cover"].defaultInput;
const aliquot = stockContracts["specimen-aliquot-balance"].defaultInput;
const revenue = stockContracts["term-limited-revenue-share"].defaultInput;
const outbox = stockContracts["atomic-outbox-commit"].defaultInput;
const spine = stockContracts["entity-spine-assembly"].defaultInput;
const observation =
  stockContracts["environmental-observation-gaps"].defaultInput;

const WITNESSES: Witness[] = [
  {
    request: {
      preset: "aquifer-allocation-balance",
      input: { ...aquifer, copy: { ...aquifer.copy, unit: "m3 界" } },
    },
    slotId: "copy.unit",
    field: "copy.unit",
    copy: "m3 界",
  },
  {
    request: {
      preset: "teacher-learning-cover",
      input: { ...teacher, caption: "Staffing arrangement 界" },
    },
    slotId: "caption",
    field: "caption",
    copy: "Staffing arrangement 界",
  },
  {
    request: {
      preset: "specimen-aliquot-balance",
      input: {
        ...aliquot,
        copy: { ...aliquot.copy, remainder: "Remainder 界" },
      },
    },
    slotId: "copy.remainder",
    field: "copy.remainder",
    copy: "Remainder 界",
  },
  {
    request: {
      preset: "term-limited-revenue-share",
      input: {
        ...revenue,
        arrangementLayout: "stacked",
        showAmounts: true,
        arrangement: { ...revenue.arrangement, label: "Demo distribution 界" },
      },
    },
    slotId: "arrangement.label",
    field: "arrangement.label",
    copy: "Demo distribution 界",
  },
  {
    request: {
      preset: "atomic-outbox-commit",
      input: { ...outbox, change: { ...outbox.change, after: "界 value" } },
    },
    slotId: "durable.after",
    field: "change.after",
    copy: "界 value",
  },
  {
    request: {
      preset: "entity-spine-assembly",
      input: {
        ...spine,
        observations: [
          { id: "界-1", entityId: "a", value: 2 },
          ...spine.observations.slice(1),
        ],
      },
    },
    slotId: "observations.0.id",
    field: "observations.0.id",
    copy: "界-1",
  },
  {
    request: {
      preset: "environmental-observation-gaps",
      input: {
        ...observation,
        copy: { ...observation.copy, areaUnit: "ha 界" },
      },
    },
    slotId: "coverage.observedUnit",
    field: "copy.areaUnit",
    copy: "ha 界",
  },
];

WITNESSES.forEach(({ request, slotId, field, copy }) => {
  test(`${request.preset} preserves Classic copy and rejects unsupported curated text on ${slotId}`, () => {
    const classic = exerciseBatch01Paint(request, [], 150, "classic");
    assert.equal(
      classic.report.ok,
      true,
      JSON.stringify(classic.report.issues),
    );
    assert.ok(classic.draw().includes(copy));

    const curated = exerciseBatch01Paint(request, [], 150, "figtree-studio");
    assert.equal(curated.report.ok, false);
    assert.partialDeepStrictEqual(curated.report.issues, [
      {
        slotId,
        field: `input.${field}`,
        reason: "unsupported-sequence",
      },
    ]);
    assert.throws(
      curated.draw,
      new RegExp(`${slotId.replaceAll(".", "\\.")}: unsupported-sequence`, "u"),
    );
  });
});

test("Revenue Share still paints the 40 px Classic amount and ruler", () => {
  const preset = "term-limited-revenue-share";
  const request = {
    preset,
    input: { ...revenue, arrangementLayout: "stacked", showAmounts: true },
  } as const;
  const patches = [createGraphicTextPatch({ data: { size: 40 } })];
  const classic = exerciseBatch01Paint(request, patches, 150, "classic");
  assert.equal(classic.report.ok, true, JSON.stringify(classic.report.issues));
  const markup = classic.draw();
  assert.match(
    markup,
    /data-amount="0"[^>]*><circle[^>]*><\/circle><text[^>]*font-size="40"/u,
  );
  assert.match(markup, /<text[^>]*y="480"[^>]*font-size="40"/u);
  ["periods.0.amounts.0", "ruler.start"].forEach((id) => {
    assert.equal(
      classic.report.layouts[`stock:${preset}::${id}`]?.slot.fontSize,
      40,
    );
  });
});

test("Revenue Share keeps the largest curated amounts apart and on the canvas", () => {
  const preset = "term-limited-revenue-share";
  const request = {
    preset,
    input: { ...revenue, arrangementLayout: "stacked", showAmounts: true },
  } as const;
  const result = exerciseBatch01Paint(
    request,
    [createGraphicTextPatch({ data: { size: 260, lineHeight: 1.5 } })],
    150,
    "inter-studio",
  );
  assert.equal(result.report.ok, true, JSON.stringify(result.report.issues));
  const amounts = getDrawnStockPaintFromMarkup(result.draw()).texts.filter(
    ({ label }) => {
      return /^\d+\.\d\d$/u.test(label);
    },
  );
  assert.equal(amounts.length, 6);
  amounts.forEach((amount, index) => {
    const { left, top, right, bottom } = amount;
    assert.ok(left >= 0 && top >= 0 && right <= 960 && bottom <= 600);
    amounts.slice(index + 1).forEach((other) => {
      const isApart =
        right <= other.left ||
        other.right <= left ||
        bottom <= other.top ||
        other.bottom <= top;
      assert.ok(isApart, `${amount.label} and ${other.label}`);
    });
  });
});

test("Environmental Observation Gaps reveals its own cell badge and rejects unsupported rough geometry", () => {
  const preset = "environmental-observation-gaps";
  const early = exerciseBatch01Paint({ preset }, [], 48, "figtree-studio");
  assert.equal(early.report.ok, true, JSON.stringify(early.report.issues));
  assert.doesNotMatch(early.draw(), /data-text-slot="fieldChecks\.0\.badge"/u);
  const settled = exerciseBatch01Paint({ preset }, [], 150, "figtree-studio");
  assert.match(settled.draw(), /data-text-slot="fieldChecks\.0\.badge"/u);

  const rough = exerciseBatch01Paint(
    { preset },
    [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
              },
            },
          },
        },
      },
    ],
    150,
    "figtree-studio",
  );
  assert.equal(rough.report.ok, false);
  assert.partialDeepStrictEqual(rough.report.issues, [
    {
      slotId: "cells.0.label",
      field: "input.cells.0.label",
      reason: "unsupported-geometry",
    },
    {
      slotId: "fieldChecks.0.badge",
      field: "input.fieldChecks.0.id",
      reason: "unsupported-geometry",
    },
  ]);
  assert.throws(rough.draw, /cells\.0\.label: unsupported-geometry/u);
});

const WEIGHTED_SLOTS = [
  ["aquifer-allocation-balance", "copy.unit"],
  ["environmental-observation-gaps", "coverage.observedUnit"],
  ["teacher-learning-cover", "caption"],
  ["term-limited-revenue-share", "arrangement.label"],
  ["specimen-aliquot-balance", "copy.remainder"],
] as const;

WEIGHTED_SLOTS.forEach(([preset, slotId]) => {
  test(`${preset} paints ${slotId} in all twelve primary font instances`, () => {
    ["figtreeStudio", "inter", "jetbrainsMono"].forEach((family) => {
      [400, 500, 600, 700].forEach((weight) => {
        const patch = createGraphicTextPatch({
          data: { family, weight: String(weight), lineHeight: 1.5 },
        });
        const result = exerciseBatch01Paint(
          { preset },
          [patch],
          150,
          "figtree-studio",
        );
        assert.equal(
          result.report.ok,
          true,
          JSON.stringify(result.report.issues),
        );
        const measured = result.report.layouts[`stock:${preset}::${slotId}`];
        assert.ok(measured?.profile === "generic");
        assert.equal(measured.slot.role.fontId, family);
        assert.equal(measured.slot.role.fontWeight, weight);
        assertGeospatialSlotPaint(measured, result.draw());
      });
    });
  });
});
