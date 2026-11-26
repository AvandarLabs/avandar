/** Travel Time Network Frontier motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "travel-time-network-frontier";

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
  kind: "entrance" | "reveal" | "travel",
): VideoThemeSource {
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

function _patchRoughShape(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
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
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("travel frontier guards entrance, travel, and reveal easing while admitting varied tempo", () => {
  const input = stockContracts[preset].defaultInput;
  (["entrance", "travel"] as const).forEach((kind) => {
    const report = fixtures.report(preset, input, _patchOvershoot(kind));
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "nodes.0.marker",
        `motion.${kind}.easing`,
      ) &&
        !_hasUnsupportedGeometry(report, "modeLabel", `motion.${kind}.easing`),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
  });
  const revealReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("reveal"),
  );
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "roads.0.id",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "roads.0.minutes",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, 70);
    });
  });
});

test("travel frontier attributes rough shape only to sketched markers while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughReport = fixtures.report(preset, input, _patchRoughShape());
  assert.equal(roughReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughReport, "nodes.0.marker", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughReport, "modeLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughReport, "nodes.0.label", "sketch.shape"),
    JSON.stringify(roughReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 70);
  });
});
