/** School Transition Rehearsal motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SchoolTransitionRehearsal/SchoolTransitionRehearsal.schema";

const preset = "school-transition-rehearsal";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    finalStepSupport: "alongside",
    stops: [{ ...base.stops[0], actionLabel: "Try" }, base.stops[1]],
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

function _patchOvershoot(
  kind: "travel" | "entrance" | "exit",
  curve: readonly [number, number, number, number],
  heavyEmphasis = false,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            easing: { overshoot: [...curve] },
            ...(heavyEmphasis
              ? { strokeWidth: { wide: 12 }, multiplier: { wide: 3 } }
              : {}),
          },
          semantic: {
            ...(heavyEmphasis
              ? {
                  stroke: {
                    emphasis: "$atomic.strokeWidth.wide",
                    scale: "$atomic.multiplier.wide",
                  },
                }
              : {}),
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
              travel: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertRehearsalTempos(input: Readonly<Input>): void {
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [20, 60, 92, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
}

function _assertRehearsalTravelOvershoot(input: Readonly<Input>): void {
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const report = fixtures.report(
      preset,
      input,
      _patchOvershoot("travel", curve),
    );
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "stops.0.actionLabel",
        "motion.travel.easing",
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "labels.example",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "labels.choice",
          "motion.travel.easing",
        ),
    );
  });
}

test("school-transition-rehearsal guards positive and negative overshoot differentially and admits tempos", () => {
  const input = _createClearInput();
  _assertRehearsalTravelOvershoot(input);
  const wideStop: Input = {
    ...input,
    stops: [{ ...input.stops[0], label: "W".repeat(16) }, input.stops[1]],
  };
  assert.ok(
    _hasUnsupportedGeometry(
      fixtures.report(
        preset,
        wideStop,
        _patchOvershoot("entrance", [0.3, 2, 0.6, 2], true),
      ),
      "stops.0.label",
      "motion.entrance.easing",
    ),
  );
  _assertRehearsalTempos(input);
});

test("school-transition-rehearsal spares whitespace slots under rough sketch and overshoot", () => {
  const input = _createClearInput();
  const blankInput: Input = {
    ...input,
    stops: [
      { ...input.stops[0], label: "   ", actionLabel: "   " },
      input.stops[1],
    ],
    people: { ...input.people, companion: "   " },
  };
  const source = fixtures.patchTheme({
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
  const blankIds = new Set([
    "stops.0.label",
    "stops.0.actionLabel",
    "people.companion",
  ]);
  const report = fixtures.report(preset, blankInput, source);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("school-transition-rehearsal attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = _createClearInput();
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "stops.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "stops.0.actionLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "labels.example", "sketch.box"),
  );
  const noStripBox = fixtures.report(
    preset,
    { ...input, showPracticeStrip: false },
    _patchRoughSketch("box"),
  );
  assert.ok(
    !_hasUnsupportedGeometry(noStripBox, "people.learner", "sketch.box"),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "stops.1.label", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "stops.0.actionLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "labels.example", "sketch.shape"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});
