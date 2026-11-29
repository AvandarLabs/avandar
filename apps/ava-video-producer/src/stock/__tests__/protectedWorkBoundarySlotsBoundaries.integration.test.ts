import assert from "node:assert/strict";
import test from "node:test";
/** Protected Work Boundary face, corner, arm, and transitive bounds. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getBoundaryObstacleClearedBounds } from "../presets/ProtectedWorkBoundary/getProtectedWorkBoundaryTextSlots/getBoundaryObstacleBounds";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ProtectedWorkBoundary/ProtectedWorkBoundary.schema";

const preset = "protected-work-boundary";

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

test("protected work boundary admits JetBrains Mono and rejects Inter on the same protected-label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      protected: "W".repeat(32),
    },
  };
  fixtures.validateDocument({
    atomic: { letterSpacing: { wide: 0.35 } },
  });
  const typography = {
    text: { graphic: { data: { weight: 700, letterSpacing: 0.35 } } },
  };
  const monoSource = _patchSemantic(typography, "jetbrainsMono", 1.5);
  const interSource = _patchSemantic(typography, "inter", 1.5);

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "labels.protected", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /labels\.protected/);
});

test("protected work boundary intersects inner card and outer defer-tray rounded corners additively", () => {
  fixtures.validateDocument({
    semantic: { corner: { cell: "$radius.xl" } },
  });
  const input = stockContracts[preset].defaultInput;
  const squareSource = _patchSemantic(
    { corner: { cell: 0, scale: 0 } },
    "inter",
  );
  const roundedSource = _patchSemantic(
    { corner: { cell: 24, scale: 3 } },
    "inter",
  );
  const squareBounds = _getBounds(input, squareSource, "request.label");
  const roundedBounds = _getBounds(input, roundedSource, "request.label");
  assert.ok(
    roundedBounds.x > squareBounds.x &&
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
    "card and tray rounded-rect insets shrink request.label bounds additively",
  );
});

test("protected work boundary enforces worker-arm clearance and transitive slot-column clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const tallWorkerInput: Input = {
    ...base,
    workerLabel: "WWWWWWW WWWWWWWW WWWWWWW",
  };
  const normalSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    1.5,
  );
  const tallSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    2.4,
  );
  assert.equal(
    fixtures.report(preset, base, tallSource).ok,
    true,
    "single-line worker label clears arm even at lineHeight 2.4",
  );
  const armCollisionReport = fixtures.report(
    preset,
    tallWorkerInput,
    tallSource,
  );
  assert.equal(armCollisionReport.ok, false);
  assert.ok(
    _hasIssue(armCollisionReport, "workerLabel", "height-overflow"),
    JSON.stringify(armCollisionReport.issues),
  );
  assert.equal(
    fixtures.report(preset, tallWorkerInput, normalSource).ok,
    true,
    "compact lineHeight clears the moving arm",
  );

  const emptyMiddleColumn: Input = {
    ...base,
    labels: { ...base.labels, work: " " },
  };
  const slot0Label = _getBounds(
    emptyMiddleColumn,
    normalSource,
    "slots.0.label",
  );
  const slot0Work = _getBounds(
    emptyMiddleColumn,
    normalSource,
    "slots.0.workLabel",
  );
  assert.ok(
    slot0Label.y + slot0Label.height <= 425 && slot0Work.y >= 230,
    "transitive column clearance links slots.0.label and slots.0.workLabel across whitespace kind",
  );
});

test("protected work boundary includes the analytical quadratic Bezier extremum for the worker arm", () => {
  const input = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter", 1.5);
  const protectedSlot = fixtures
    .slots(preset, input, source)
    .find(propEq("slotId", "labels.protected"));
  assert.ok(protectedSlot && protectedSlot.policy !== "single-line");
  const probeSlot = {
    ...protectedSlot,
    text: "W",
    x: 648,
    y: 55,
    maxWidth: 400,
    maxLines: 1,
    anchor: "middle" as const,
  };
  const emphasisHalf = 1.5;
  const bounds = getBoundaryObstacleClearedBounds({
    slot: probeSlot,
    initial: { left: 0, top: 0, right: 960, bottom: 600 },
    staticObstacles: [],
    timeline: [
      {
        frame: 76,
        slotsVisible: true,
        requestVisible: true,
        dispositionVisible: false,
        requestX: 660,
        requestY: 60,
        requestWidth: 103.5,
      },
    ],
    input,
    metrics: { defaultHalf: 1, emphasisHalf, cardRadius: 6, trayRadius: 8 },
    requiresSlotsVisible: false,
    requiresDispositionVisible: false,
  });
  const exactCurveYMin =
    120 * (7 / 62) ** 2 + 130 * (7 / 62) * (55 / 62) + 72 * (55 / 62) ** 2;
  assert.ok(
    bounds.y + bounds.height <= exactCurveYMin - emphasisHalf + 1e-6,
    `expected bottom <= ${exactCurveYMin - emphasisHalf}, got ${bounds.y + bounds.height}`,
  );
});
