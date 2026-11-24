/** Cache Reuse face, corner, rule-stroke, origin-stroke, and clearance. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "cache-reuse";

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

test("cache reuse admits JetBrains Mono and rejects Figtree on the same requester key width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    request: {
      ...base.request,
      key: "W".repeat(20),
    },
  };
  const dataPatch = {
    text: { graphic: { data: { size: 15, weight: "700" } } },
  };
  const monoSource = _patchSemantic(dataPatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataPatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "request.key.requester", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /request\.key\.requester/);
});

test("cache reuse enforces additive rounded-corner insets and origin default-stroke bounds", () => {
  const base = stockContracts[preset].defaultInput;
  const cornerInput = {
    ...base,
    result: { ...base.result, value: "g\n" },
  };
  const roundedOrigin = fixtures
    .slots(
      preset,
      cornerInput,
      _patchSemantic({ corner: { scale: 3 }, stroke: { default: 8 } }, "inter"),
    )
    .find((slot) => {
      return slot.slotId === "result.value.origin";
    });
  const squareOrigin = fixtures
    .slots(
      preset,
      cornerInput,
      _patchSemantic({ corner: { scale: 0 }, stroke: { default: 8 } }, "inter"),
    )
    .find((slot) => {
      return slot.slotId === "result.value.origin";
    });
  assert.ok(roundedOrigin?.availableBounds && squareOrigin?.availableBounds);
  assert.ok(roundedOrigin.availableBounds.x > squareOrigin.availableBounds.x);

  const thickOriginInput = {
    ...base,
    pathLabels: {
      ...base.pathLabels,
      miss: "W".repeat(26),
    },
  };
  const thickOrigin = _patchSemantic({
    stroke: { default: 12, scale: 3 },
    text: {
      graphic: { data: { size: 12, weight: "700", letterSpacing: 0.4 } },
    },
  });
  const originReport = fixtures.report(preset, thickOriginInput, thickOrigin);
  assert.equal(originReport.ok, false);
  assert.ok(
    _hasIssue(originReport, "result.value.origin", "height-overflow"),
    JSON.stringify(originReport.issues),
  );
  const pathMiss = fixtures
    .slots(preset, thickOriginInput, thickOrigin)
    .find((slot) => {
      return slot.slotId === "pathLabels.miss";
    });
  assert.ok(pathMiss?.availableBounds);
  assert.equal(pathMiss.availableBounds.width, 410 - 18);
});

test("cache reuse rejects stored-value collision with the emphasis shelf rule", () => {
  const base = stockContracts[preset].defaultInput;
  const thickRule = _patchSemantic({ stroke: { emphasis: 12, scale: 3 } });
  const report = fixtures.report(preset, base, thickRule);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "result.value.stored", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, base, thickRule, 150);
  }, /result\.value\.stored/);
});

test("cache reuse keeps transitive vertical clearance across whitespace intermediate result.label", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceMiddleInput = {
    ...base,
    systemLabels: {
      ...base.systemLabels,
      origin: `${"W".repeat(11)} ${"W".repeat(10)}`,
    },
    result: {
      ...base.result,
      label: " ",
    },
  };
  const tallOrigin = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    5,
  );
  const report = fixtures.report(preset, whitespaceMiddleInput, tallOrigin);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "systemLabels.origin", "height-overflow") &&
      _hasIssue(report, "result.value.origin", "height-overflow"),
    JSON.stringify(report.issues),
  );
});
