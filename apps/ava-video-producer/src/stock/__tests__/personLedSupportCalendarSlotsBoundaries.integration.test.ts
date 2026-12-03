/** Person-Led Support Calendar face, clearance, corner, and panel bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PersonLedSupportCalendar/PersonLedSupportCalendar.schema";

const preset = "person-led-support-calendar";

function _getMinimumInput(): Input {
  return stockContracts[preset].fixtures[1].input;
}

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
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("person-led support calendar admits JetBrains Mono and rejects Inter when a time-band label reaches the panel border", () => {
  const base = _getMinimumInput();
  const boundaryInput: Input = {
    ...base,
    timeBands: [
      { ...base.timeBands[0], label: "W".repeat(12) },
      base.timeBands[1],
    ],
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "timeBands.0.label", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /timeBands\.0\.label/);
});

test("person-led support calendar enforces obstacle-free vertical clearance between agreement and example copy", () => {
  const base = _getMinimumInput();
  const tallTheme = fixtures.patchDataText({ font: "inter", lineHeight: 2.3 });
  const agreementText = `${"W".repeat(9)} ${"W".repeat(9)} ${"W".repeat(9)}`;
  const controlInput: Input = {
    ...base,
    copy: { ...base.copy, agreement: agreementText, example: "" },
  };
  const collidingInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      agreement: agreementText,
      example: "Fictional planning example",
    },
  };
  const passReport = fixtures.report(preset, controlInput, tallTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, controlInput, tallTheme, 150);
  });
  const failReport = fixtures.report(preset, collidingInput, tallTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.agreement", "height-overflow") &&
      _hasIssue(failReport, "copy.example", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, tallTheme, 150);
  }, /copy\.(agreement|example)/);
});

test("person-led support calendar tightens day-heading bounds under larger panel corner radius", () => {
  const input = _getMinimumInput();
  const sharpLeft = _getBounds(input, _patchCornerScale(0), "days.0.label");
  const roundedLeft = _getBounds(input, _patchCornerScale(3), "days.0.label");
  const sharpRight = _getBounds(input, _patchCornerScale(0), "days.1.label");
  const roundedRight = _getBounds(input, _patchCornerScale(3), "days.1.label");
  assert.ok(
    roundedLeft.x > sharpLeft.x &&
      roundedRight.x + roundedRight.width < sharpRight.x + sharpRight.width,
    JSON.stringify({ sharpLeft, roundedLeft, sharpRight, roundedRight }),
  );
});

test("person-led support calendar rejects proposal captions straddling the grid panel bottom border", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(defaultReport.ok, false);
  assert.ok(
    _hasIssue(defaultReport, "commitments.1.proposalLabel", "height-overflow"),
    JSON.stringify(defaultReport.issues),
  );
  const hyphenInput: Input = {
    ..._getMinimumInput(),
    commitments: [
      _getMinimumInput().commitments[0],
      { ..._getMinimumInput().commitments[1], label: "-" },
    ],
  };
  const hyphenReport = fixtures.report(preset, hyphenInput, source);
  assert.equal(hyphenReport.ok, true, JSON.stringify(hyphenReport.issues));
});

test("person-led support calendar enforces proposalLabel vs copy.agreement clearance when reveal.duration is 0", () => {
  const zeroReveal = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { duration: { zero: 0 } },
          semantic: {
            motion: { reveal: { duration: "$atomic.duration.zero" } },
          },
        },
      },
    },
  });
  const base = stockContracts[preset].defaultInput;
  const defaultAgreement = _getBounds(
    base,
    fixtures.theme("inter"),
    "copy.agreement",
  );
  const zeroRevealAgreement = _getBounds(base, zeroReveal, "copy.agreement");
  assert.ok(
    zeroRevealAgreement.y > defaultAgreement.y + 1,
    JSON.stringify({ defaultAgreement, zeroRevealAgreement }),
  );
  const emptyProposal = _getBounds(
    _getMinimumInput(),
    zeroReveal,
    "copy.agreement",
  );
  assert.equal(emptyProposal.y, defaultAgreement.y);
});

test("person-led support calendar clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const report = fixtures.report(preset, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter(propEq("reason", "invalid-input")).length,
    0,
    JSON.stringify(report.issues),
  );
});
