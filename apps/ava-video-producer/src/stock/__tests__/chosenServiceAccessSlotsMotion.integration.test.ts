/** Chosen Service Access easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ChosenServiceAccess/ChosenServiceAccess.schema";

const preset = "chosen-service-access";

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

function _patchTravelOvershoot(
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
          semantic: {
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

function _patchSketchProfile(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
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
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("chosen service access guards positive and negative travel overshoot while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  (
    [
      [0.3, 2, 0.6, 2],
      [0.3, -1, 0.6, -1],
    ] as const
  ).forEach((bezier) => {
    const source = _patchTravelOvershoot(bezier);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "services.0.label",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "labels.participant",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "scenarioCaption",
          "motion.travel.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 90);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("chosen service access attributes rough box differentially by exposure and accessChange while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const rampInput: Input = {
    ...base,
    labels: { ...base.labels, staff: "Service provider team" },
  };
  const clearInput: Input = {
    ...rampInput,
    accessChange: "clear-entrance",
  };
  const roughBoxSource = _patchSketchProfile("box");

  const rampReport = fixtures.report(preset, rampInput, roughBoxSource);
  assert.equal(rampReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(rampReport, "services.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(rampReport, "labels.choice", "sketch.box") &&
      !_hasUnsupportedGeometry(rampReport, "labels.staff", "sketch.box") &&
      !_hasUnsupportedGeometry(rampReport, "scenarioCaption", "sketch.box"),
    JSON.stringify(rampReport.issues),
  );

  const clearReport = fixtures.report(preset, clearInput, roughBoxSource);
  assert.ok(
    _hasUnsupportedGeometry(clearReport, "labels.staff", "sketch.box") &&
      !_hasUnsupportedGeometry(clearReport, "scenarioCaption", "sketch.box"),
    JSON.stringify(clearReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, rampInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, rampInput, classicExtreme, 90);
  });
});

test("chosen service access attributes rough shape differentially on direct vs shielded slots", () => {
  const input = stockContracts[preset].defaultInput;
  const roughShapeSource = _patchSketchProfile("shape");
  const defaultReport = fixtures.report(preset, input, roughShapeSource);
  assert.equal(defaultReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      defaultReport,
      "services.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        defaultReport,
        "labels.participant",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        defaultReport,
        "labels.choice",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        defaultReport,
        "scenarioCaption",
        "sketch.shape",
      ),
    JSON.stringify(defaultReport.issues),
  );

  const exposedInput: Input = {
    ...input,
    services: input.services.map((service) => {
      return { ...service, label: " " };
    }),
    labels: { ...input.labels, participant: " ", staff: " " },
  };
  const exposedReport = fixtures.report(preset, exposedInput, roughShapeSource);
  assert.ok(
    _hasUnsupportedGeometry(exposedReport, "labels.choice", "sketch.shape") &&
      _hasUnsupportedGeometry(exposedReport, "scenarioCaption", "sketch.shape"),
    JSON.stringify(exposedReport.issues),
  );
});
