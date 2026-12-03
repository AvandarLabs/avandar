import assert from "node:assert/strict";
import test from "node:test";
/** Source Refresh face, divider, corner, slide, and write-count checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "state-preserving-source-refresh";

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
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: unknown,
  source: ReturnType<typeof _patchSemantic>,
  slotId: string,
) {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("state preserving source refresh admits JetBrains Mono and rejects Figtree on the same literal ID width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const wideId = "W".repeat(10);
  const boundaryInput = {
    ...base,
    records: [
      { ...base.records[0], id: wideId },
      base.records[1],
      base.records[2],
    ],
    sourceRows: [{ id: wideId, label: "Site A North" }, base.sourceRows[1]],
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 17, weight: "700" } } },
  };
  const monoSource = _patchSemantic(dataSizePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataSizePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "records.0.id", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /records\.0\.id/);
});

test("state preserving source refresh enforces divider, pencil icon, and 2D write-count vs context clearances", () => {
  const base = stockContracts[preset].defaultInput;
  const thin = _patchSemantic({ stroke: { default: 1, scale: 1 } });
  const thick = _patchSemantic({ stroke: { default: 12, scale: 3 } });
  assert.ok(
    _getBounds(base, thick, "records.0.label").x +
      _getBounds(base, thick, "records.0.label").width <
      _getBounds(base, thin, "records.0.label").x +
        _getBounds(base, thin, "records.0.label").width,
  );
  assert.ok(
    _getBounds(base, thick, "records.0.status").x >
      _getBounds(base, thin, "records.0.status").x,
  );
  assert.ok(
    _getBounds(base, thick, "writeCount").x >
      _getBounds(base, thin, "writeCount").x,
  );

  const longContext = {
    ...base,
    copy: { ...base.copy, context: "W".repeat(38) },
  };
  const wideContextTheme = _patchSemantic(
    { text: { graphic: { data: { letterSpacing: 0.4, stroke: 8 } } } },
    "inter",
  );
  const overlapReport = fixtures.report(preset, longContext, wideContextTheme);
  assert.ok(
    !overlapReport.ok &&
      _hasIssue(overlapReport, "copy.context", "height-overflow") &&
      _hasIssue(overlapReport, "writeCount", "height-overflow"),
    JSON.stringify(overlapReport.issues),
  );
  assert.ok(
    _getBounds(longContext, wideContextTheme, "copy.context").y >
      _getBounds(base, _patchSemantic({}), "copy.context").y,
  );
});

test("state preserving source refresh applies additive rounded-corner insets from both human-pin and outer row boxes", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic(
    {
      corner: { chip: 36, scale: 3 },
      text: { graphic: { data: { size: 22 } } },
    },
    "inter",
  );
  const square = _patchSemantic(
    {
      corner: { chip: 0, scale: 0 },
      text: { graphic: { data: { size: 22 } } },
    },
    "inter",
  );
  assert.ok(
    _getBounds(base, rounded, "records.0.status").x >
      _getBounds(base, square, "records.0.status").x,
  );
  assert.ok(
    _getBounds(base, rounded, "records.0.assignee").x +
      _getBounds(base, rounded, "records.0.assignee").width <
      _getBounds(base, square, "records.0.assignee").x +
        _getBounds(base, square, "records.0.assignee").width,
  );
  assert.ok(
    _getBounds(base, rounded, "records.0.id").x >
      _getBounds(base, square, "records.0.id").x,
  );
});

test("state preserving source refresh rejects pencil miter-join collisions on writeCount and copy.context", () => {
  const base = stockContracts[preset].defaultInput;

  const p2MiterTheme = _patchSemantic({ stroke: { default: 12, scale: 2.9 } });
  const writeCountReport = fixtures.report(preset, base, p2MiterTheme);
  assert.ok(
    !writeCountReport.ok &&
      _hasIssue(writeCountReport, "writeCount", "word-overflow"),
    JSON.stringify(writeCountReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, base, p2MiterTheme, 150);
  }, /writeCount/);
  assert.throws(() => {
    return fixtures.render(preset, base, p2MiterTheme, 36);
  }, /writeCount/);

  const p4VerticalInput = {
    ...base,
    copy: { ...base.copy, context: "W".repeat(38) },
  };
  const p4VerticalTheme = _patchSemantic({
    stroke: { default: 3, scale: 2.1 },
    text: { graphic: { data: { letterSpacing: 0.4 } } },
  });
  const verticalReport = fixtures.report(
    preset,
    p4VerticalInput,
    p4VerticalTheme,
  );
  assert.ok(
    !verticalReport.ok &&
      _hasIssue(verticalReport, "copy.context", "height-overflow"),
    JSON.stringify(verticalReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, p4VerticalInput, p4VerticalTheme, 150);
  }, /copy\.context/);

  const p4HorizontalInput = {
    ...base,
    copy: { ...base.copy, context: "W".repeat(36) },
  };
  const p4HorizontalTheme = _patchSemantic({
    stroke: { default: 12, scale: 2 },
    text: { graphic: { data: { letterSpacing: 0.35 } } },
  });
  const horizontalReport = fixtures.report(
    preset,
    p4HorizontalInput,
    p4HorizontalTheme,
  );
  assert.ok(
    !horizontalReport.ok &&
      _hasIssue(horizontalReport, "copy.context", "height-overflow"),
    JSON.stringify(horizontalReport.issues),
  );
  const p4RoughReport = fixtures.report(
    preset,
    p4HorizontalInput,
    _patchSemantic({
      stroke: { default: 12, scale: 2 },
      text: { graphic: { data: { letterSpacing: 0.35 } } },
      sketch: { shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
    }),
  );
  assert.ok(
    p4RoughReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.context" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.shape"
      );
    }),
    JSON.stringify(p4RoughReport.issues),
  );
});

test("state preserving source refresh enforces source-slide coexistence and transitive ID clearance across whitespace labels", () => {
  const base = stockContracts[preset].defaultInput;
  const slideInput = {
    ...base,
    records: [
      { ...base.records[0], label: "g".repeat(6) },
      base.records[1],
      base.records[2],
    ],
    sourceRows: [{ id: "a", label: "\u00C5".repeat(6) }, base.sourceRows[1]],
  };
  const lowAscenderControlInput = {
    ...slideInput,
    sourceRows: [{ id: "a", label: "x".repeat(6) }, base.sourceRows[1]],
  };
  const slideStroke = _patchSemantic({
    text: { graphic: { data: { stroke: 26 } } },
  });
  const slideReport = fixtures.report(preset, slideInput, slideStroke);
  assert.ok(
    !slideReport.ok &&
      _hasIssue(slideReport, "records.0.label", "height-overflow"),
    JSON.stringify(slideReport.issues),
  );
  const controlReport = fixtures.report(
    preset,
    lowAscenderControlInput,
    slideStroke,
  );
  assert.equal(
    controlReport.issues.some(propEq("slotId", "records.0.label")),
    false,
    JSON.stringify(controlReport.issues),
  );
  const labelBounds = _getBounds(slideInput, slideStroke, "records.0.label");
  assert.ok(labelBounds.y + labelBounds.height < 209.5);
  const tallSourceBounds = _getBounds(
    slideInput,
    _patchSemantic({ text: { graphic: { data: { stroke: 34 } } } }),
    "records.0.sourceLabel",
  );
  assert.ok(tallSourceBounds.y > 112.5);

  const blankLabelInput = {
    ...base,
    records: [
      base.records[0],
      { ...base.records[1], id: "W".repeat(10), label: " " },
      base.records[2],
    ],
    sourceRows: [base.sourceRows[0], { id: "W".repeat(10), label: " " }],
  };
  const wideIdTheme = _patchSemantic(
    { text: { graphic: { data: { size: 17, weight: "700" } } } },
    "figtreeStudio",
  );
  const blankReport = fixtures.report(preset, blankLabelInput, wideIdTheme);
  assert.equal(blankReport.ok, false);
  assert.ok(
    _hasIssue(blankReport, "records.1.id", "word-overflow"),
    JSON.stringify(blankReport.issues),
  );
  const tightenedId = _getBounds(blankLabelInput, wideIdTheme, "records.1.id");
  assert.ok(tightenedId.x + tightenedId.width <= 220);
});
