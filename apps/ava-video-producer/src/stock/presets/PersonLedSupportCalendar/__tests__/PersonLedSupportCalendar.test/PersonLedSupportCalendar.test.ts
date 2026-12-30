import { PersonLedSupportCalendarTestState } from "./PersonLedSupportCalendarTestState";

const {
  render: _render,
  getVisibleTexts: _getVisibleTexts,
  EXCLUDED_TEXT_FIELDS,
  booking: _booking,
  isInCell: _isInCell,
} = PersonLedSupportCalendarTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propNotEq } from "@avandar/utils";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { personLedSupportCalendarContract } from "../../PersonLedSupportCalendar.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  changedInput,
} from "../../PersonLedSupportCalendar.fixtures";
import { inputSchema } from "../../PersonLedSupportCalendar.schema";
import { PlannerVisibilityAssertions } from "../../PlannerVisibilityAssertions";
import { assertHandOnTab as _assertHandOnTab } from "./assertHandOnTab";
import { assertParticipantGripClearsFullFrame as _assertParticipantGripClearsFullFrame } from "./assertParticipantGripClearsFullFrame";
import { assertWorkerContactPlacesProposalInput as _assertWorkerContactPlacesProposalInput } from "./assertWorkerContactPlacesProposalInput";

test("the agreed support appointment remains one rendered booking", () => {
  assert.ok(_render({ frame: 150 }).includes('data-booking="visit"'));
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: personLedSupportCalendarContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

test("only the support booking changes cells; proposal ghosts never duplicate bookings", () => {
  const setup = _render({ frame: 36 }),
    hold = _render({ frame: 150 });
  assert.equal(
    _booking({ markup: setup, id: "care" }),
    _booking({ markup: hold, id: "care" }),
  );
  assert.ok(_isInCell({ markup: setup, id: "care", cell: "0,0" }));
  assert.ok(_isInCell({ markup: setup, id: "visit", cell: "0,0" }));
  assert.ok(_isInCell({ markup: hold, id: "visit", cell: "1,0" }));
  assert.equal((hold.match(/data-booking=/g) ?? []).length, 2);
  assert.equal((hold.match(/data-proposal-ghost=/g) ?? []).length, 1);
  assert.doesNotMatch(
    _render({ frame: 150, input: changedInput }),
    /data-proposal-ghost=/,
  );
  assert.ok(
    _isInCell({
      markup: _render({ frame: 150, input: changedInput }),
      id: "visit",
      cell: "1,1",
    }),
  );
});

test("worker contact places the proposal; participant contact carries it to the agreed cell", () => {
  Array.from({ length: 97 }, (_, index) => {
    return 12 + index * 0.25;
  }).forEach((frame) => {
    _assertHandOnTab({
      markup: _render({ frame }),
      bookingId: "visit",
      person: "worker",
    });
  });
  [DEFAULT_INPUT, fixtures[2].input, changedInput].forEach((input) => {
    return _assertWorkerContactPlacesProposalInput(input);
  });
  _assertHandOnTab({
    markup: _render({ frame: 120 }),
    bookingId: "visit",
    person: "worker",
  });
});

test("maximum-grid final bookings stay separate and inside their actual cells", () => {
  const markup = _render({ frame: 150, input: fixtures[2].input });
  const boxes = [...markup.matchAll(/<rect data-booking[^>]+>/g)].map(
    (match) => {
      return {
        x: SvgAttributes.getNumberFromMarkup({
          attributes: match[0],
          name: "x",
        }),
        y: SvgAttributes.getNumberFromMarkup({
          attributes: match[0],
          name: "y",
        }),
        width: SvgAttributes.getNumberFromMarkup({
          attributes: match[0],
          name: "width",
        }),
        height: SvgAttributes.getNumberFromMarkup({
          attributes: match[0],
          name: "height",
        }),
      };
    },
  );
  assert.equal(boxes.length, 5);
  boxes.forEach((box, index) => {
    assert.ok(
      ["0", "1", "2", "3"].some((column) => {
        return ["0", "1", "2"].some((row) => {
          const cell = `${column},${row}`;
          return _isInCell({ markup, id: `${index}`, cell });
        });
      }),
    );
    boxes.slice(index + 1).forEach((other) => {
      return assert.ok(
        box.x + box.width <= other.x ||
          other.x + other.width <= box.x ||
          box.y + box.height <= other.y ||
          other.y + other.height <= box.y,
      );
    });
  });
});

test("the participant grip clears the full proposal caption and agreed booking label", () => {
  const input = {
    ...fixtures[2].input,
    commitments: fixtures[2].input.commitments.map((item) => {
      return { ...item, label: "界界界界界 界界界界界 界界界界界 界界界界" };
    }),
  };
  [52, 76, 100].forEach((frame) => {
    return _assertParticipantGripClearsFullFrame({ frame, input });
  });
});

test("settled conflict preserves both actual labels through opaque-booking paint", () => {
  const markup = _render({ frame: 44 });
  PlannerVisibilityAssertions.assertCommitmentLabelsVisible({
    markup,
    labels: ["Caregiving", "Planning visit"],
  });
  ["care", "visit"].forEach((id) => {
    assert.ok(
      _isInCell({ markup, id, cell: "0,0" }),
      "Both stand side by side in the conflicting planner cell",
    );
  });
});

test("carry across the same row preserves every existing commitment label", () => {
  const input = inputSchema.parse({
    ...fixtures[2].input,
    commitments: fixtures[2].input.commitments
      .filter(propNotEq("id", "3"))
      .map((item) => {
        return {
          ...item,
          label: `${"界".repeat(21)}${item.id}`,
          ...(item.kind === "support"
            ? { agreedDayId: "3", agreedBandId: "0" }
            : {}),
        };
      }),
  });
  Array.from({ length: 89 }, (_, index) => {
    return index + 12;
  }).forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    PlannerVisibilityAssertions.assertCommitmentLabelsVisible({
      markup,
      labels: input.commitments.map(prop("label")),
    });
    assert.equal((markup.match(/data-kind="support"/g) ?? []).length, 1);
  });
});
