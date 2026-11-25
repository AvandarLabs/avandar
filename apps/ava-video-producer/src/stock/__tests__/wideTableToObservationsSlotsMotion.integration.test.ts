/** Wide Table To Observations easing, tempo coexistence, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/WideTableToObservations/WideTableToObservations.schema";

const preset = "wide-table-to-observations";

function _createClearedInput(): Input {
  return {
    ...stockContracts[preset].fixtures[3].input,
    measures: [
      { id: "received", label: "Received", unit: " " },
      { id: "used", label: "Used", unit: " " },
    ],
    subjects: [
      {
        id: "a",
        label: " ",
        values: [
          { measureId: "received", value: 12 },
          { measureId: "used", value: 8 },
        ],
      },
      {
        id: "b",
        label: " ",
        values: [
          { measureId: "received", value: 5 },
          { measureId: "used", value: null },
        ],
      },
    ],
  };
}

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

function _patchOvershoot(kind: "travel" | "reveal"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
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
            sketch: { box: "$sketch.profile.rough" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("wide table to observations rejects uncertified travel and reveal easing while admitting fast tempo", () => {
  const input = _createClearedInput();
  const travelReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("travel"),
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "strips.0.0.value",
      "motion.travel.easing",
    ),
    JSON.stringify(travelReport.issues),
  );
  const revealReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("reveal"),
  );
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "copy.context",
      "motion.reveal.easing",
    ),
    JSON.stringify(revealReport.issues),
  );
  const fastSource = _patchTempo(1.5);
  assert.equal(fixtures.report(preset, input, fastSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastSource, 150);
  });
});

test("wide table to observations detects slow-tempo overlap across source measure, value heading, and omitted ledger", () => {
  const base = _createClearedInput();
  const wideMeasureInput: Input = {
    ...base,
    measures: [
      { id: "received", label: "W".repeat(16), unit: " " },
      base.measures[1],
    ],
  };
  const normalSource = _patchTempo(1.0);
  assert.equal(
    fixtures.report(preset, wideMeasureInput, normalSource).ok,
    true,
  );
  const slowSource = _patchTempo(0.8);
  const slowReport = fixtures.report(preset, wideMeasureInput, slowSource);
  assert.equal(slowReport.ok, false);
  assert.ok(
    slowReport.issues.some((issue) => {
      return issue.slotId === "source.measures.0.label";
    }) &&
      slowReport.issues.some((issue) => {
        return issue.slotId === "headings.value";
      }) &&
      slowReport.issues.some((issue) => {
        return issue.slotId === "ledger.omitted";
      }),
    JSON.stringify(slowReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wideMeasureInput, slowSource, 112);
  });
});

function _patchRoughBoxTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("wide table to observations attributes rough box on headings, captions, ledger, and strips while preserving Classic admission", () => {
  const input = _createClearedInput();
  const smoothSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, input, smoothSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, smoothSource, 150);
  });
  const roughBox = _patchRoughBoxTheme();
  const roughBoxReport = fixtures.report(preset, input, roughBox);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "strips.0.0.value", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "headings.subject",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(roughBoxReport, "ledger.omitted", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "copy.context", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughBox, 150);
  }, /headings\.subject|strips\.0\.0\.value/);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      90,
    );
  });
});
