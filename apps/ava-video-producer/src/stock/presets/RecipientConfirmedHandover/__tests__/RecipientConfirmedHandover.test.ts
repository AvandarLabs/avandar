import { RecipientConfirmedHandoverTestState } from "./RecipientConfirmedHandoverTestState";

const {
  render: _render,
  getVisibleTexts: _getVisibleTexts,
  EXCLUDED_TEXT_FIELDS,
} = RecipientConfirmedHandoverTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import {
  createGraphicTextPatch,
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { recipientConfirmedHandoverContract } from "../RecipientConfirmedHandover.contract";
import {
  changedInput,
  DEFAULT_INPUT,
  MINIMUM_INPUT,
  DENSE_INPUT,
  fixtures,
  invalidInputs,
} from "../RecipientConfirmedHandover.fixtures";
import { inputSchema } from "../RecipientConfirmedHandover.schema";
import { assertReceiptQuantitiesEqualCompletedInput as _assertReceiptQuantitiesEqualCompletedInput } from "./assertReceiptQuantitiesEqualCompletedInput";
import { assertRecipientIndicatesPullsReleasesInput as _assertRecipientIndicatesPullsReleasesInput } from "./assertRecipientIndicatesPullsReleasesInput";
import { registerRecipientActionAssertions } from "./registerRecipientActionAssertions";

test("changed recipient hold frame renders three basket and three delivery items with selected quantity two", () => {
  const markup = _render({ frame: 150, input: changedInput });
  assert.equal((markup.match(/data-owner="basket"/g) ?? []).length, 3);
  assert.equal((markup.match(/data-owner="delivery"/g) ?? []).length, 3);
  assert.match(markup, /data-selected="2"/);
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: recipientConfirmedHandoverContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

test("receipt quantities equal completed physical moves while each offered unit remains singular", () => {
  fixtures.forEach(({ input }) => {
    return _assertReceiptQuantitiesEqualCompletedInput(input);
  });
});

test("selection cannot exceed line availability or accepted aggregate limits", () => {
  const invalid = [
    {
      ...MINIMUM_INPUT,
      contents: [{ ...MINIMUM_INPUT.contents[0], selectedUnits: 0 }],
    },
    {
      ...MINIMUM_INPUT,
      contents: [{ ...MINIMUM_INPUT.contents[0], selectedUnits: 2 }],
    },
    {
      ...DENSE_INPUT,
      contents: DENSE_INPUT.contents.map((item) => {
        return { ...item, offeredUnits: 4 };
      }),
    },
    {
      ...DENSE_INPUT,
      contents: DENSE_INPUT.contents.map((item) => {
        return { ...item, selectedUnits: item.offeredUnits };
      }),
    },
  ];
  invalid.forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
});

test("unknown goods, fractional quantities and invalid initials fail strict validation", () => {
  [
    {
      ...DEFAULT_INPUT,
      contents: [{ ...DEFAULT_INPUT.contents[0], offeredUnits: 1.5 }],
    },
    {
      ...DEFAULT_INPUT,
      contents: [{ ...DEFAULT_INPUT.contents[0], symbol: "unknown" }],
    },
    {
      ...DEFAULT_INPUT,
      receiptLabels: { ...DEFAULT_INPUT.receiptLabels, extra: true },
    },
    { ...DEFAULT_INPUT, initialsText: "abcd" },
  ].forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
});

test("recipient indicates, pulls and releases each selected unit with a connected hand", () => {
  fixtures.forEach(({ input }) => {
    return _assertRecipientIndicatesPullsReleasesInput(input);
  });
});

test("recipient hand releases continuously before reaching for another selected unit", () => {
  Array.from(
    { length: Math.max(0, Math.ceil((5 - 1) / 1)) },
    (_, sampleIndex) => {
      return 1 + sampleIndex * 1;
    },
  ).forEach((ordinal) => {
    const boundary = 33 + ordinal * 12;
    const hands = [boundary - 0.001, boundary].map((frame) => {
      const hand = _render({ frame, input: DENSE_INPUT }).match(
        /<circle data-recipient-hand[^>]*>/,
      );
      assert.ok(hand);
      return [
        SvgAttributes.getNumberFromMarkup({ attributes: hand[0], name: "cx" }),
        SvgAttributes.getNumberFromMarkup({ attributes: hand[0], name: "cy" }),
      ];
    });
    assert.ok(
      Math.hypot(hands[1][0] - hands[0][0], hands[1][1] - hands[0][1]) < 1,
      "the hand must not jump from the carried unit to a resting pose",
    );
  });
});

registerRecipientActionAssertions(_render);

test("Classic recipient-confirmed-handover preserves acknowledgement wrapping under tall line spacing", () => {
  const input = structuredClone(DEFAULT_INPUT);
  input.receiptLabels.acknowledgement = "W".repeat(28);
  const patch = createGraphicTextPatch({ data: { lineHeight: 4.2 } });
  const request = {
    preset: "recipient-confirmed-handover",
    input,
    schemaVersion: 1,
  } as const;
  const theme = { themeId: "classic", documents: [], patches: [patch] };
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = drawStock(
    request,
    getSourceWithThemePatch("classic", patch),
    150,
  );
  assert.match(
    markup,
    /<text aria-label="W{28}"[^>]*>.*?<tspan[^>]*dy="50\.4[^"]*"/u,
  );
});

test("handover counts only contacts and issues matching copies after confirmation", () => {
  const input = inputSchema.parse(DEFAULT_INPUT);
  const opening = _render({ frame: 28, input });
  assert.match(opening, /data-receipt="grain" data-selected="0"/);
  assert.match(opening, /data-shelf-count="3"/);
  assert.doesNotMatch(opening, /data-acknowledgement|data-receipt-copy/);
  [42, 54, 66].forEach((dock, index) => {
    [dock - 0.25, dock, dock + 0.25].forEach((frame, sample) => {
      const markup = _render({ frame, input });
      const landed = index + Number(sample > 0);
      assert.equal((markup.match(/data-owner="basket"/g) ?? []).length, landed);
      assert.match(
        markup,
        new RegExp(
          `data-receipt="grain" data-selected="${Math.min(2, landed)}"`,
        ),
      );
    });
  });
  assert.doesNotMatch(
    _render({ frame: 111.75, input }),
    /data-acknowledgement/,
  );
  assert.match(_render({ frame: 112, input }), /data-acknowledgement="tick"/);
  assert.doesNotMatch(_render({ frame: 127.75, input }), /data-receipt-copy/);
  const beforeCompare = _render({ frame: 92.75, input });
  const comparison = _render({ frame: 93, input });
  assert.match(beforeCompare, /aria-label="Offered items"/);
  assert.doesNotMatch(beforeCompare, /aria-label="Kept by delivery team"/);
  assert.match(comparison, /aria-label="Kept by delivery team"/);
  assert.deepEqual(
    [...comparison.matchAll(/data-shelf-count="(\d)"/g)].map((match) => {
      return Number(match[1]);
    }),
    [1, 0, 2],
  );
  const held = _render({ frame: 133, input });
  assert.equal((held.match(/data-receipt-copy=/g) ?? []).length, 2);
  assert.deepEqual(
    [...held.matchAll(/data-copy-count="(\d)"/g)].map((match) => {
      return Number(match[1]);
    }),
    [2, 1, 0, 2, 1, 0],
  );
});
