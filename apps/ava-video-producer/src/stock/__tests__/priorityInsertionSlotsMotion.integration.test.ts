/** Priority Insertion motion easing, tempo, stagger, and sketch checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PriorityInsertion/PriorityInsertion.schema";

const preset = "priority-insertion";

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

test("priority insertion guards travel and reveal easing even when original slot outlines are off", () => {
  const noSlotsInput: Input = {
    ...stockContracts[preset].defaultInput,
    showOriginalPositions: false,
  };
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, noSlotsInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "queue.0.label",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "incomingItem.label",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, noSlotsInput, source, 114);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, noSlotsInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [38, 108, 121, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, noSlotsInput, source, frame);
      });
    });
  });
});

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("priority insertion attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "queue.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "incomingItem.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "serviceLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "positions.0", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "positions.0", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "priorityLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "queue.0.label", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 114);
  });
});
