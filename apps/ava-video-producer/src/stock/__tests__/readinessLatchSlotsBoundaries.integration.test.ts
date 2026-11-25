/** Readiness Latch face, corner, pin-cap, stroke, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "readiness-latch";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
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
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("readiness latch admits Inter and rejects JetBrains Mono on the same shared-action boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    sharedAction: "iiiiiiiiiiiiiiiiiiiiiiii",
  };
  const typography = {
    corner: { cell: 18, scale: 3 },
    stroke: { default: 2, scale: 1 },
    text: {
      graphic: {
        data: { weight: 700, letterSpacing: 0.1 },
      },
    },
  };
  const interSource = _patchSemantic(typography, "inter");
  const monoSource = _patchSemantic(typography, "jetbrainsMono");
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, true, JSON.stringify(interReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  });
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, false);
  assert.ok(
    _hasIssue(monoReport, "sharedAction", "word-overflow"),
    JSON.stringify(monoReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  }, /sharedAction/);
});

test("readiness latch applies additive result corner insets and round pin-cap clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const square = _patchSemantic({ corner: { cell: 12, scale: 0 } }, "inter");
  const rounded = _patchSemantic({ corner: { cell: 12, scale: 3 } }, "inter");
  assert.equal(fixtures.report(preset, base, square).ok, true);

  const squareAction = _getBounds(base, square, "sharedAction");
  const roundedAction = _getBounds(base, rounded, "sharedAction");
  assert.ok(
    roundedAction.x + roundedAction.width < squareAction.x + squareAction.width,
    "rounded result box corners shrink sharedAction right bound additively",
  );

  const twoLineStatus = {
    ...base,
    copy: {
      ...base.copy,
      ready: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const thinPin = _patchSemantic({ stroke: { scale: 1 } }, "inter");
  const thickPin = _patchSemantic({ stroke: { scale: 3 } }, "inter");
  assert.equal(fixtures.report(preset, twoLineStatus, thinPin).ok, true);
  const thickPinReport = fixtures.report(preset, twoLineStatus, thickPin);
  assert.equal(thickPinReport.ok, false);
  assert.ok(
    _hasIssue(thickPinReport, "participants.0.ready", "word-overflow"),
    JSON.stringify(thickPinReport.issues),
  );
});

test("readiness latch enforces transitive vertical clearance when participant states are hidden", () => {
  const verticalNoStates = {
    ...stockContracts[preset].fixtures[3].input,
    showParticipantStates: false,
    showWorkValues: true,
  };
  const source = _patchSemantic({}, "inter");
  const controlReport = fixtures.report(preset, verticalNoStates, source);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const labelBounds = _getBounds(
    verticalNoStates,
    source,
    "participants.0.label",
  );
  const unitSlot = fixtures
    .slots(preset, verticalNoStates, source)
    .find((candidate) => {
      return candidate.slotId === "participants.0.unitLabel";
    });
  assert.ok(unitSlot);
  assert.ok(
    labelBounds.y + labelBounds.height <= unitSlot.y,
    "label bottom stays transitively bounded above unitLabel when states are hidden",
  );

  const base = stockContracts[preset].defaultInput;
  const whitespaceMiddle = {
    ...base,
    participants: [
      { id: "a", label: "Left", ready: true, workUnits: 1 },
      { id: "b", label: " ", ready: true, workUnits: 1 },
      { id: "c", label: "Right", ready: true, workUnits: 1 },
    ],
  };
  const middleReport = fixtures.report(preset, whitespaceMiddle, source);
  assert.equal(middleReport.ok, true, JSON.stringify(middleReport.issues));
  const firstLabelBounds = _getBounds(
    whitespaceMiddle,
    source,
    "participants.0.label",
  );
  const thirdLabel = fixtures
    .slots(preset, whitespaceMiddle, source)
    .find((candidate) => {
      return candidate.slotId === "participants.2.label";
    });
  assert.ok(thirdLabel);
  assert.ok(
    firstLabelBounds.y + firstLabelBounds.height <= thirdLabel.y,
    "participants.0.label stays transitively bounded above participants.2.label across a whitespace sibling",
  );
});
