/** Motion easing and stagger regressions for PDF Grid Reconstruction. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pdf-grid-reconstruction";

function _patchMotion(motion: Record<string, unknown>, font = "figtreeStudio") {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, 1.5),
    inner: { patches: [{ other: { video: { semantic: { motion } } } }] },
  });
}

function _hasScaleArrive(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === "unsupported-geometry" &&
      issue.field === field
    );
  });
}

test("pdf grid reconstruction rejects uncertified travel easing on result columns for authored and profile curves", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    signal: "tagged-cells" as const,
  };
  const authored = _patchMotion({
    easingProfile: "authored",
    travel: { easing: [0.3, 2, 0.6, 2] },
  });
  const authoredReport = fixtures.report(preset, input, authored);
  assert.equal(authoredReport.ok, false);
  ["grid.result.columnLabels.0", "grid.result.rows.0.cells.0.lines.0"].forEach(
    (slotId) => {
      assert.ok(
        _hasScaleArrive(authoredReport, slotId, "motion.travel.easing"),
      );
    },
  );
  assert.equal(
    authoredReport.issues.some((issue) => {
      return issue.slotId === "grid.source.columnLabels.0";
    }),
    false,
  );
  assert.throws(() => {
    return fixtures.render(preset, input, authored, 120);
  }, /grid\.result/);

  const snappy = _patchMotion({
    easingProfile: "snappy",
    easingProfiles: { snappy: [0.3, -1, 0.7, 2] },
  });
  const snappyReport = fixtures.report(preset, input, snappy);
  assert.ok(
    _hasScaleArrive(
      snappyReport,
      "grid.result.columnLabels.0",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("pdf grid reconstruction rejects uncertified entrance easing on source cells and reveal easing on ruled or whitespace modes", () => {
  const base = stockContracts[preset].defaultInput;
  const entranceOvershoot = _patchMotion({
    easingProfile: "authored",
    entrance: { easing: [0.3, -1, 0.6, -1] },
  });
  const entranceReport = fixtures.report(preset, base, entranceOvershoot);
  assert.ok(
    _hasScaleArrive(
      entranceReport,
      "grid.source.rows.0.cells.0.lines.0",
      "motion.entrance.easing",
    ),
  );
  assert.equal(
    entranceReport.issues.some((issue) => {
      return issue.slotId === "grid.result.rows.0.cells.0.lines.0";
    }),
    false,
  );

  const revealOvershoot = _patchMotion({
    easingProfile: "authored",
    reveal: { easing: [0.3, 2, 0.6, 2] },
  });
  (["ruling-lines", "whitespace"] as const).forEach((signal) => {
    const report = fixtures.report(
      preset,
      { ...base, signal },
      revealOvershoot,
    );
    assert.ok(_hasScaleArrive(report, "copy.source", "motion.reveal.easing"));
    assert.ok(
      _hasScaleArrive(
        report,
        "grid.source.columnLabels.0",
        "motion.reveal.easing",
      ),
    );
  });
  const taggedRevealReport = fixtures.report(
    preset,
    { ...base, signal: "tagged-cells" },
    revealOvershoot,
  );
  assert.equal(taggedRevealReport.ok, true);
});

test("pdf grid reconstruction rejects stagger values that push the last result column past settled cue", () => {
  const base = stockContracts[preset].defaultInput;
  const fourColumns = {
    ...base,
    signal: "tagged-cells" as const,
    grid: {
      columnLabels: ["A", "B", "C", "D"],
      rows: [
        ["1", "2", "3", "4"],
        ["5", "6", "7", "8"],
      ],
    },
  };
  const slowStagger = _patchMotion({
    tempo: 0.8,
    stagger: { list: 5 },
    staggerScale: 3,
  });
  const report = fixtures.report(preset, fourColumns, slowStagger);
  assert.equal(report.ok, false);
  assert.ok(
    _hasScaleArrive(
      report,
      "grid.result.columnLabels.3",
      "motion.staggerScale",
    ),
  );
  assert.ok(
    _hasScaleArrive(
      report,
      "grid.result.rows.0.cells.3.lines.0",
      "motion.staggerScale",
    ),
  );
  const listStaggerReport = fixtures.report(
    preset,
    fourColumns,
    _patchMotion({ stagger: { list: 11 } }),
  );
  assert.ok(
    _hasScaleArrive(
      listStaggerReport,
      "grid.result.columnLabels.3",
      "motion.stagger.list",
    ),
  );
});

test("pdf grid reconstruction preserves Classic admission under rough shapes, large corners, and overshooting curves", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    signal: "whitespace" as const,
  };
  const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const classicExtreme = getScopedVideoThemeSource({
    outer: getChartSource("arial", 1.5),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                sketch: { box: roughProfile, shape: roughProfile },
                corner: { chip: 48, scale: 3 },
                motion: {
                  easingProfile: "authored",
                  tempo: 0.8,
                  stagger: { list: 5 },
                  staggerScale: 3,
                  reveal: { easing: [0.3, 2, 0.6, 2] },
                  travel: { easing: [0.3, 2, 0.6, 2] },
                  entrance: { easing: [0.3, -1, 0.6, -1] },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 120);
  });
});
