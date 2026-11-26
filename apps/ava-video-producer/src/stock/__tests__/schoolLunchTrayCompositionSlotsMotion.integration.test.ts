/** School Lunch Tray Composition motion easing, tempo, stagger, and sketch. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "school-lunch-tray-composition";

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

function _patchOvershoot(kind: "travel" | "exit"): VideoThemeSource {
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
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("school lunch guards travel and exit easing while admitting tempo and stagger scales", () => {
  const input = stockContracts[preset].defaultInput;
  (["travel", "exit"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "trays.0.compartments.0.label",
        `motion.${kind}.easing`,
      ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 92);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [36, 48, 92, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("school lunch attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBox,
      "trays.0.compartments.0.label",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBox, "learners.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "labels.matchesPlan", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "labels.plan", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "caption", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "trays.0.compartments.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShape,
        "plannedComponents.2.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShape, "labels.plan", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShape,
        "plannedComponents.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "caption", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 92);
  });
});

test("school lunch attributes rough shape to legend index across whitespace component labels", () => {
  const base = stockContracts[preset].defaultInput;
  const roughShape = _patchRoughSketch("shape");
  (["fruit", "vegetables"] as const).forEach((symbol) => {
    const emptyTrays = base.trays.map((tray) => {
      return { ...tray, componentIds: [] };
    });
    const whitespaceInput = {
      ...base,
      plannedComponents: [
        { id: "g", label: " ", symbol: "grain" as const },
        { id: "s", label: "Produce", symbol },
      ],
      trays: emptyTrays,
    };
    const blankReport = fixtures.report(preset, whitespaceInput, roughShape);
    assert.equal(blankReport.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        blankReport,
        "plannedComponents.0.index",
        "sketch.shape",
      ),
      `${symbol}:${JSON.stringify(blankReport.issues)}`,
    );
    const labeledInput = {
      ...whitespaceInput,
      plannedComponents: [
        { ...whitespaceInput.plannedComponents[0], label: "Grain" },
        whitespaceInput.plannedComponents[1],
      ],
    };
    const labeledReport = fixtures.report(preset, labeledInput, roughShape);
    assert.ok(
      !_hasUnsupportedGeometry(
        labeledReport,
        "plannedComponents.0.index",
        "sketch.shape",
      ),
      `${symbol}:${JSON.stringify(labeledReport.issues)}`,
    );
  });
});
