/** Document Region Drift Check face, region-stroke, ordinal, clearance. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "document-region-drift-check";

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

test("document region drift check admits JetBrains Mono and rejects Figtree on the same saved.header width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    saved: { ...base.saved, header: "W".repeat(30) },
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
    _hasIssue(figtreeReport, "saved.header", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /saved\.header/);
});

test("document region drift check enforces saved-region outline stroke against entering current.header while small regions pass", () => {
  const base = stockContracts[preset].defaultInput;
  const fullRegion = {
    ...base,
    saved: {
      ...base.saved,
      box: [0, 0, 100, 100] as [number, number, number, number],
    },
  };
  const tinyRegion = {
    ...base,
    saved: {
      ...base.saved,
      box: [50, 50, 50.000000001, 50.000000001] as [
        number,
        number,
        number,
        number,
      ],
    },
  };
  const thickOutline = _patchSemantic({ stroke: { outline: 12, scale: 3 } });
  const fullReport = fixtures.report(preset, fullRegion, thickOutline);
  assert.equal(fullReport.ok, false);
  assert.ok(
    _hasIssue(fullReport, "current.header", "height-overflow"),
    JSON.stringify(fullReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, fullRegion, thickOutline, 150);
  }, /current\.header/);

  const tinyReport = fixtures.report(preset, tinyRegion, thickOutline);
  assert.equal(tinyReport.ok, true, JSON.stringify(tinyReport.issues));
});

test("document region drift check applies 2D overlap clearance between current.detectorOrdinal and review status", () => {
  const base = stockContracts[preset].defaultInput;
  const wideReview = {
    ...base,
    labels: {
      ...base.labels,
      review: `${"W".repeat(25)}${"\u00C5".repeat(5)}`,
    },
  };
  const shortReview = {
    ...base,
    labels: { ...base.labels, review: "R" },
  };
  const tallOrdinalTheme = _patchSemantic(
    {
      text: {
        graphic: { data: { weight: "700", stroke: 6, letterSpacing: 0.4 } },
      },
    },
    "inter",
    1.5,
  );
  const wideReport = fixtures.report(preset, wideReview, tallOrdinalTheme);
  assert.equal(wideReport.ok, false);
  assert.ok(
    _hasIssue(wideReport, "current.detectorOrdinal", "height-overflow") &&
      _hasIssue(wideReport, "labels.review", "height-overflow"),
    JSON.stringify(wideReport.issues),
  );

  const shortReport = fixtures.report(preset, shortReview, tallOrdinalTheme);
  assert.equal(
    shortReport.issues.some((issue) => {
      return (
        issue.slotId === "current.detectorOrdinal" ||
        issue.slotId === "labels.review"
      );
    }),
    false,
    JSON.stringify(shortReport.issues),
  );

  const wideOrdinal = fixtures
    .slots(preset, wideReview, _patchSemantic({}, "inter"))
    .find((slot) => {
      return slot.slotId === "current.detectorOrdinal";
    });
  const shortOrdinal = fixtures
    .slots(preset, shortReview, _patchSemantic({}, "inter"))
    .find((slot) => {
      return slot.slotId === "current.detectorOrdinal";
    });
  assert.ok(wideOrdinal?.availableBounds && shortOrdinal?.availableBounds);
  assert.ok(
    wideOrdinal.availableBounds.y + wideOrdinal.availableBounds.height <
      shortOrdinal.availableBounds.y + shortOrdinal.availableBounds.height,
  );
});

test("document region drift check keeps transitive vertical clearance across empty saved.header and whitespace copy.source", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceSourceInput = {
    ...base,
    copy: {
      ...base.copy,
      context: `${"W".repeat(16)} ${"W".repeat(17)}`,
      source: " ",
    },
  };
  const tallTheme = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    5,
  );
  const topReport = fixtures.report(preset, whitespaceSourceInput, tallTheme);
  assert.equal(topReport.ok, false);
  assert.ok(
    _hasIssue(topReport, "copy.context", "height-overflow") &&
      _hasIssue(topReport, "labels.saved", "height-overflow"),
    JSON.stringify(topReport.issues),
  );

  const emptyHeaderInput = {
    ...base,
    saved: { ...base.saved, header: "" },
    current: { ...base.current, header: "" },
  };
  const tallFingerprint = _patchSemantic(
    { text: { graphic: { data: { size: 130 } } } },
    "inter",
    1.5,
  );
  const headerReport = fixtures.report(
    preset,
    emptyHeaderInput,
    tallFingerprint,
  );
  assert.equal(headerReport.ok, false);
  assert.ok(
    _hasIssue(headerReport, "saved.page", "height-overflow"),
    JSON.stringify(headerReport.issues),
  );
  const savedPage = fixtures
    .slots(preset, emptyHeaderInput, tallFingerprint)
    .find((slot) => {
      return slot.slotId === "saved.page";
    });
  assert.ok(savedPage?.availableBounds);
  assert.ok(
    savedPage.availableBounds.y + savedPage.availableBounds.height < 360,
  );
});
