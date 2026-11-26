/** Recipient Confirmed Handover face, tick, clearance, and receipt bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RecipientConfirmedHandover/RecipientConfirmedHandover.schema";

const preset = "recipient-confirmed-handover";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("recipient confirmed handover admits JetBrains Mono and rejects Inter when acknowledgement hits the tick mark", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    acknowledgementMark: "tick",
    receiptLabels: {
      ...base.receiptLabels,
      acknowledgement: `${"W".repeat(15)}g`,
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.7,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.7,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "receiptLabels.acknowledgement", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /receiptLabels\.acknowledgement/);
});

test("recipient confirmed handover admits the same acknowledgement under initials when tick obstacle is absent", () => {
  const base = stockContracts[preset].defaultInput;
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.7,
    weight: 700,
  });
  const initialsInput: Input = {
    ...base,
    acknowledgementMark: "initials",
    receiptLabels: {
      ...base.receiptLabels,
      acknowledgement: `${"W".repeat(15)}g`,
    },
  };
  const report = fixtures.report(preset, initialsInput, interSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, initialsInput, interSource, 150);
  });
});

test("recipient confirmed handover enforces obstacle-free vertical text clearance between retained and teamCopy", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 700,
    letterSpacing: 0.35,
  });
  const collidingInput: Input = {
    ...base,
    participantLabels: { deliveryTeam: "Team", recipient: "Recipient" },
    receiptLabels: {
      ...base.receiptLabels,
      acknowledgement: "Checked",
      retained: `${"W".repeat(12)} ${"W".repeat(12)} Wg`,
      teamCopy: "Delivery copy",
    },
  };
  const clearedInput: Input = {
    ...collidingInput,
    receiptLabels: {
      ...collidingInput.receiptLabels,
      teamCopy: "   ",
    },
  };
  const failReport = fixtures.report(preset, collidingInput, tallTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "receiptLabels.retained", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  const passReport = fixtures.report(preset, clearedInput, tallTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.ok(
    _getBounds(collidingInput, tallTheme, "receiptLabels.retained").height <
      _getBounds(clearedInput, tallTheme, "receiptLabels.retained").height,
  );
});

test("recipient confirmed handover tightens quantity-list clearance and receipt corner inset under theme scaling", () => {
  const withList = stockContracts[preset].defaultInput;
  const withoutList: Input = { ...withList, showQuantityList: false };
  const source = fixtures.theme("inter");
  const rowWithList = _getBounds(withList, source, "contents.0.label");
  const rowWithoutList = _getBounds(withoutList, source, "contents.0.label");
  assert.ok(
    rowWithList.y + rowWithList.height <
      rowWithoutList.y + rowWithoutList.height,
    "quantity list caps goods row bottom tighter than next row label",
  );
  const wideCorner = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { wideCorner: 3 } },
          semantic: { corner: { scale: "$atomic.multiplier.wideCorner" } },
        },
      },
    },
  });
  const headingDefault = _getBounds(withList, source, "receiptLabels.heading");
  const headingWide = _getBounds(withList, wideCorner, "receiptLabels.heading");
  assert.ok(
    headingWide.x > headingDefault.x &&
      headingWide.width < headingDefault.width,
    "larger receipt corner scale insets receipt heading horizontally",
  );
  const crampedRaw = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.1,
  });
  assert.throws(() => {
    return fixtures.render(preset, withList, crampedRaw, 150);
  }, /receipt\.rows\.0\.received|contents\.0\.quantity/);
});
