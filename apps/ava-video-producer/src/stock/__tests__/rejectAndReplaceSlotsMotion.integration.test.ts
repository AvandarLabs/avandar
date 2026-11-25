/** Reject and Replace motion easing, tempo, and rough box/shape/edge checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RejectAndReplace/RejectAndReplace.schema";

const preset = "reject-and-replace";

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

function _patchRoughEdge(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      components: {
        Edge: {
          defaultProps: {
            sketch: "$sketch.profile.rough",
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
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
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

test("reject and replace guards travel and reveal easing across both link toggle states and admits valid tempos", () => {
  const unlinkedInput: Input = {
    ...stockContracts[preset].defaultInput,
    showCriterionLink: false,
  };
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, unlinkedInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(report, "criterion", `motion.${kind}.easing`) &&
        _hasUnsupportedGeometry(
          report,
          "rejected.label",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, unlinkedInput, source, 90);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, unlinkedInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [30, 80, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, unlinkedInput, source, frame);
      });
    });
  });
});

function _patchRoughShape(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("reject and replace attributes rough box, shape, and conditional edge profiles while admitting Classic extremes", () => {
  const linkedInput = stockContracts[preset].defaultInput;
  const unlinkedInput: Input = { ...linkedInput, showCriterionLink: false };
  const roughEdge = _patchRoughEdge();
  const linkedEdgeReport = fixtures.report(preset, linkedInput, roughEdge);
  assert.equal(linkedEdgeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      linkedEdgeReport,
      "criterion",
      "components.Edge.sketch",
    ) &&
      !_hasUnsupportedGeometry(
        linkedEdgeReport,
        "replacement.label",
        "components.Edge.sketch",
      ),
    JSON.stringify(linkedEdgeReport.issues),
  );
  assert.equal(fixtures.report(preset, unlinkedInput, roughEdge).ok, true);

  const roughShapeReport = fixtures.report(
    preset,
    linkedInput,
    _patchRoughShape(),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "rejected.label",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "criterion", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, linkedInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, linkedInput, classicExtreme, 150);
  });
});
