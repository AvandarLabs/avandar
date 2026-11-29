/** Recipient Confirmed Handover motion easing, tempo, stagger, and sketch. */

import assert from "node:assert/strict";
import test from "node:test";
import { propNotEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "recipient-confirmed-handover";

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
  kind: "travel" | "entrance" | "reveal",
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

function _patchTempoStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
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
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("recipient confirmed handover guards travel, entrance, and reveal easing", () => {
  const input = stockContracts[preset].defaultInput;
  const checks: ReadonlyArray<
    Readonly<{
      kind: "travel" | "entrance" | "reveal";
      slotIds: readonly string[];
    }>
  > = [
    {
      kind: "travel",
      slotIds: ["contents.0.label", "receipt.rows.0.received"],
    },
    { kind: "entrance", slotIds: ["participantLabels.recipient"] },
    { kind: "reveal", slotIds: ["receiptLabels.acknowledgement"] },
  ];
  checks.forEach(({ kind, slotIds }) => {
    const report = fixtures.report(preset, input, _patchOvershoot(kind));
    assert.ok(
      slotIds.every((slotId) => {
        return _hasUnsupportedGeometry(report, slotId, `motion.${kind}.easing`);
      }),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("recipient confirmed handover admits tempo and stagger scaling across loop frames", () => {
  const input = stockContracts[preset].defaultInput;
  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 34, 114, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("recipient confirmed handover attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const tickInput = stockContracts[preset].defaultInput;
  const initialsInput = stockContracts[preset].fixtures[3].input;
  const roughBox = fixtures.report(preset, tickInput, _patchRoughSketch("box"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "receiptLabels.heading", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "contents.0.label", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughTick = fixtures.report(
    preset,
    tickInput,
    _patchRoughSketch("shape"),
  );
  const roughInit = fixtures.report(
    preset,
    initialsInput,
    _patchRoughSketch("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughTick,
      "receiptLabels.acknowledgement",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughInit, "contents.0.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughInit,
        "receiptLabels.acknowledgement",
        "sketch.shape",
      ),
    JSON.stringify([roughTick.issues, roughInit.issues]),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, tickInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, tickInput, classicExtreme, 150);
  });
});

test("recipient confirmed handover clamps extreme curated bounds without invalid-input issues", () => {
  const extreme = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    fixtures.extremeTheme(),
  );
  assert.ok(
    extreme.issues.every(propNotEq("reason", "invalid-input")),
    JSON.stringify(extreme.issues),
  );
});
