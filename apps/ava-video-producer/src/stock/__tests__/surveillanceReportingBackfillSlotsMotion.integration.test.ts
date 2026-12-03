/** Surveillance Reporting Backfill motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SurveillanceReportingBackfill/SurveillanceReportingBackfill.schema";

const preset = "surveillance-reporting-backfill";

function _hasUnsupportedGeometry(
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

function _patchOvershoot(
  kind: "entrance" | "travel",
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [kind]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchTempo(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

function _createClassicExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { triple: 3 },
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              entrance: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertBackfillOvershoot(
  input: Readonly<Input>,
  curve: readonly [number, number, number, number],
): void {
  const entranceReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("entrance", curve),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      entranceReport,
      "totals.revised",
      "motion.entrance.easing",
    ) &&
      !_hasUnsupportedGeometry(
        entranceReport,
        "totals.earlier",
        "motion.entrance.easing",
      ) &&
      !_hasUnsupportedGeometry(
        entranceReport,
        "copy.context",
        "motion.entrance.easing",
      ),
  );
  const travelReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("travel", curve),
  );
  const expectedSlot = curve[1] > 0 ? "tokens.0.key" : "copy.newReports";
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      expectedSlot,
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "copy.context",
        "motion.travel.easing",
      ),
  );
}

test("surveillance backfill guards positive and negative entrance and travel overshoot differentially", () => {
  const input = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    _assertBackfillOvershoot(input, curve);
  });
});

test("surveillance backfill admits tempos and spares blank labels under rough sketch and overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, base, source, 60);
    });
  });
  const blankInput: Input = {
    ...base,
    copy: { ...base.copy, newReports: " " },
    eventBins: base.eventBins.map((bin, index) => {
      return index === 0 ? { ...bin, label: "" } : bin;
    }),
  };
  const combined = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankIds = new Set(["copy.newReports", "eventBins.0.label"]);
  assert.deepEqual(
    fixtures.report(preset, blankInput, combined).issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

function _assertRoughSketchCase(
  input: Readonly<Input>,
  kind: "box" | "shape",
  expectedSlots: readonly string[],
  exemptSlot: string,
): void {
  const report = fixtures.report(preset, input, _patchRoughSketch(kind));
  const field = `sketch.${kind}`;
  assert.equal(report.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(_hasUnsupportedGeometry(report, slotId, field), slotId);
  });
  assert.equal(_hasUnsupportedGeometry(report, exemptSlot, field), false);
}

test("surveillance backfill attributes rough box and rough shape accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  _assertRoughSketchCase(
    input,
    "box",
    ["tokens.0.key", "eventBins.0.label"],
    "copy.context",
  );
  _assertRoughSketchCase(
    input,
    "shape",
    ["totals.earlier", "copy.newReports"],
    "eventBins.0.label",
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});

test("surveillance backfill attributes rough box on empty prior-outline bin while smooth stays clean", () => {
  const base = stockContracts[preset].defaultInput;
  const emptyBinInput: Input = {
    ...base,
    showPriorOutline: true,
    records: base.records.filter((record) => {
      return record.eventBinId !== base.eventBins[2].id;
    }),
  };
  const smoothReport = fixtures.report(preset, emptyBinInput, fixtures.theme());
  assert.equal(smoothReport.ok, true);
  const roughReport = fixtures.report(
    preset,
    emptyBinInput,
    _patchRoughSketch("box"),
  );
  assert.equal(roughReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughReport, "eventBins.2.label", "sketch.box"),
  );
});
