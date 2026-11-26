/** Interpreted Case Dialogue motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/InterpretedCaseDialogue/InterpretedCaseDialogue.schema";

const preset = "interpreted-case-dialogue";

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

function _patchRevealCurve(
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
              reveal: { easing: "$atomic.easing.overshoot" },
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
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _createBoldRow1DataRole(): Record<string, string> {
  return {
    family: "$atomic.fontFamily.selected",
    size: "$fontSizes.3xs",
    weight: "$atomic.fontWeight.bold",
    lineHeight: "$lineHeights.selected",
    letterSpacing: "$atomic.letterSpacing.selected",
    color: "$color.text",
  };
}

function _patchRow1GestureTheme(
  mode: "overshoot" | "rough-shape",
): VideoThemeSource {
  const lineHeight = mode === "overshoot" ? 2.2 : 2.43;
  const modeSemantic =
    mode === "overshoot"
      ? {
          motion: {
            easingProfile: "authored",
            reveal: { easing: "$atomic.easing.overshoot" },
          },
        }
      : { sketch: { shape: "$sketch.profile.rough" } };
  return fixtures.patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.35 },
            strokeWidth: { emphasis: 12, hairline: 0.5 },
            multiplier: { triple: 3 },
            ...(mode === "overshoot"
              ? { easing: { overshoot: [0.2, 2, 0.2, 2] } }
              : {}),
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.emphasis",
              hairline: "$atomic.strokeWidth.hairline",
              scale: "$atomic.multiplier.triple",
            },
            ...modeSemantic,
            text: { graphic: { data: _createBoldRow1DataRole() } },
          },
        },
      },
    },
  });
}

function _createRow1Input(bubbleLayout: "paired" | "stacked"): Input {
  const base = stockContracts[preset].defaultInput;
  const longText = "WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW WWWWWW";
  return {
    ...base,
    bubbleLayout,
    people: { participant: "P", worker: "W", interpreter: "I" },
    turns:
      bubbleLayout === "paired"
        ? [base.turns[0], { ...base.turns[1], originalText: longText }]
        : [{ ...base.turns[0], interpretedText: longText }, base.turns[1]],
  };
}

test("interpreted case dialogue attributes Row 1 bubble gesture overshoot and rough shape without Row 0 false positives", () => {
  const overshoot = fixtures.report(
    preset,
    _createRow1Input("paired"),
    _patchRow1GestureTheme("overshoot"),
  );
  assert.equal(overshoot.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshoot,
      "turns.1.original.text",
      "motion.reveal.easing",
    ) &&
      !_hasUnsupportedGeometry(
        overshoot,
        "turns.0.original.text",
        "motion.reveal.easing",
      ),
    JSON.stringify(overshoot.issues),
  );
  const roughShape = fixtures.report(
    preset,
    _createRow1Input("stacked"),
    _patchRow1GestureTheme("rough-shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "turns.0.interpreted.text",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(
        roughShape,
        "turns.0.original.text",
        "sketch.shape",
      ),
    JSON.stringify(roughShape.issues),
  );
});

test("interpreted case dialogue guards positive and negative reveal overshoot differentially", () => {
  const base = stockContracts[preset].defaultInput;
  const workerUnderGesture: Input = {
    ...base,
    people: { ...base.people, worker: "Caseworker AB" },
  };
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const source = _patchRevealCurve(curve);
    const report = fixtures.report(preset, workerUnderGesture, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "people.worker",
        "motion.reveal.easing",
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "labels.example",
          "motion.reveal.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "turns.0.original.text",
          "motion.reveal.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, workerUnderGesture, source, 55);
    });
  });
});

test("interpreted case dialogue certifies slow and fast tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [28, 55, 110, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("interpreted case dialogue attributes rough box and shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const box = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(box.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(box, "turns.0.original.text", "sketch.box") &&
      _hasUnsupportedGeometry(box, "labels.original", "sketch.box") &&
      _hasUnsupportedGeometry(box, "labels.example", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "people.interpreter", "sketch.box"),
    JSON.stringify(box.issues),
  );
  const shape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(shape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shape, "people.interpreter", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        shape,
        "turns.0.original.text",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shape, "labels.example", "sketch.shape"),
    JSON.stringify(shape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 55);
  });
});
