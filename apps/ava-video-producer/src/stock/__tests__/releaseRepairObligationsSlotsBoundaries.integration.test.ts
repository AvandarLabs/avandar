/** Release Repair Obligations face, corner, notch, bracket, and clearance. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "release-repair-obligations";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("release repair obligations admits Figtree and rejects JetBrains Mono on the same single-notch ordinal boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const singleNotch = {
    ...base,
    issues: [base.issues[0]],
    issueMarks: "margin-notches" as const,
  };
  const figtreeSource = getChartSource("figtreeStudio", 1.5);
  const monoSource = getChartSource("jetbrainsMono", 1.5);
  const figtreeReport = fixtures.report(preset, singleNotch, figtreeSource);
  assert.equal(figtreeReport.ok, true, JSON.stringify(figtreeReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, singleNotch, figtreeSource, 150);
  });
  const monoReport = fixtures.report(preset, singleNotch, monoSource);
  assert.equal(monoReport.ok, false);
  assert.ok(
    _hasIssue(monoReport, "artifact.issues.0.ordinal", "word-overflow"),
    JSON.stringify(monoReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, singleNotch, monoSource, 150);
  }, /artifact\.issues\.0\.ordinal/);
});

test("release repair obligations enforces guide vs prototype rounded corners and tab rounded insets from corner.scale", () => {
  const base = stockContracts[preset].defaultInput;
  const prototypeInput = {
    ...base,
    artifact: { ...base.artifact, kind: "prototype" as const },
  };
  const roundedPrototype = fixtures.slots(
    preset,
    prototypeInput,
    _patchSemantic({ corner: { scale: 3 } }),
  );
  const roundedGuide = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { scale: 3 } }),
  );
  const protoLabel = roundedPrototype.find((slot) => {
    return slot.slotId === "artifact.label";
  });
  const guideLabel = roundedGuide.find((slot) => {
    return slot.slotId === "artifact.label";
  });
  assert.ok(protoLabel?.availableBounds && guideLabel?.availableBounds);
  assert.ok(protoLabel.availableBounds.x > guideLabel.availableBounds.x);

  const tallOrdinal = { text: { graphic: { data: { size: 18 } } } };
  const roundedTab = fixtures
    .slots(
      preset,
      base,
      _patchSemantic({ ...tallOrdinal, corner: { scale: 3 } }),
    )
    .find((slot) => {
      return slot.slotId === "artifact.issues.0.ordinal";
    });
  const squareTab = fixtures
    .slots(
      preset,
      base,
      _patchSemantic({ ...tallOrdinal, corner: { scale: 0 } }),
    )
    .find((slot) => {
      return slot.slotId === "artifact.issues.0.ordinal";
    });
  assert.ok(roundedTab?.availableBounds && squareTab?.availableBounds);
  assert.ok(roundedTab.availableBounds.x > squareTab.availableBounds.x);
});

test("release repair obligations rejects resolved-checkmark, held-bracket, and connector-stroke collisions", () => {
  const base = stockContracts[preset].defaultInput;
  const longResolved = {
    ...base,
    issues: [{ ...base.issues[0], label: "W".repeat(22) }, base.issues[1]],
  };
  const thickDefault = _patchSemantic({ stroke: { default: 12, scale: 3 } });
  const checkReport = fixtures.report(preset, longResolved, thickDefault);
  assert.equal(checkReport.ok, false);
  assert.ok(
    _hasIssue(checkReport, "artifact.issues.0.label", "word-overflow"),
    JSON.stringify(checkReport.issues),
  );

  const heldInput = {
    ...base,
    issues: [{ ...base.issues[0], state: "open" as const }, base.issues[1]],
    labels: {
      ...base.labels,
      held: "W".repeat(28),
      register: "W".repeat(28),
    },
  };
  const thickBracket = _patchSemantic({
    stroke: { heavy: 12, scale: 3 },
  });
  const heldReport = fixtures.report(preset, heldInput, thickBracket);
  assert.equal(heldReport.ok, false);
  assert.ok(
    _hasIssue(heldReport, "labels.held", "height-overflow") &&
      _hasIssue(heldReport, "labels.register", "word-overflow"),
    JSON.stringify(heldReport.issues),
  );

  const denseInput = stockContracts[preset].fixtures[2].input;
  const thickOutline = _patchSemantic({ stroke: { outline: 12, scale: 3 } });
  const connectorReport = fixtures.report(preset, denseInput, thickOutline);
  assert.equal(connectorReport.ok, false);
  assert.ok(
    _hasIssue(connectorReport, "labels.register", "height-overflow") &&
      _hasIssue(connectorReport, "register.0.label", "height-overflow"),
    JSON.stringify(connectorReport.issues),
  );
});

test("release repair obligations keeps transitive vertical clearance when intermediate labels are whitespace-only", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceMiddle = {
    ...base,
    artifact: {
      ...base.artifact,
      label: `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(6)}`,
    },
    labels: { ...base.labels, limitations: " " },
  };
  const tallHeading = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    5,
  );
  const report = fixtures.report(preset, whitespaceMiddle, tallHeading);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "artifact.label", "height-overflow") &&
      _hasIssue(report, "artifact.issues.0.label", "height-overflow"),
    JSON.stringify(report.issues),
  );
});
