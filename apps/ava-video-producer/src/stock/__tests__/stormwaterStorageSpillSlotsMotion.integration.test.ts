/** Stormwater Storage Spill motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StormwaterStorageSpill/StormwaterStorageSpill.schema";

const preset = "stormwater-storage-spill";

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
  kind: "reveal" | "travel",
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
            sketch: { shape: "$sketch.profile.rough" },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("stormwater storage spill guards positive and negative travel overshoot differentially and admits tempos", () => {
  const input = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const source = _patchOvershoot("travel", curve);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "copy.detained",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "copy.overflow",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "boundary.locationLabel",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(report, "balance", "motion.travel.easing"),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 150);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [0, 36, 48, 84, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

function _createRoughTravelTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: { shape: "$sketch.profile.rough" },
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("stormwater storage spill guards reveal handle overshoot on wide actor header and spares whitespace slots", () => {
  const base = stockContracts[preset].defaultInput;
  const wideActorInput: Input = {
    ...base,
    decision: { ...base.decision, actorLabel: "W".repeat(32) },
    copy: { ...base.copy, capacity: " " },
  };
  const revealReport = fixtures.report(
    preset,
    wideActorInput,
    _patchOvershoot("reveal", [0.3, 2, 0.6, 2]),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "decision.actorLabel",
      "motion.reveal.easing",
    ) &&
      !_hasUnsupportedGeometry(
        revealReport,
        "copy.disclaimer",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );
  const blankInput: Input = {
    ...base,
    copy: { ...base.copy, inflow: " ", detained: "", overflow: " " },
  };
  const blankIds = new Set(["copy.inflow", "copy.detained", "copy.overflow"]);
  assert.deepEqual(
    fixtures
      .report(preset, blankInput, _createRoughTravelTheme())
      .issues.filter((issue) => {
        return blankIds.has(issue.slotId);
      }),
    [],
  );
});

test("stormwater storage spill attributes rough-shape differentially while admitting rough-box and Classic extreme", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, roughBox).ok, true);

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const shapeReport = fixtures.report(preset, input, roughShape);
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shapeReport, "copy.inflow", "sketch.shape") &&
      _hasUnsupportedGeometry(
        shapeReport,
        "detentionCapacityM3",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        shapeReport,
        "boundary.locationLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shapeReport, "copy.disclaimer", "sketch.shape"),
    JSON.stringify(shapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughShape, 150);
  });

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
