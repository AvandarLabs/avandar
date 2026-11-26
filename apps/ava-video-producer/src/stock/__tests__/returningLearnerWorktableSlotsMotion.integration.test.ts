/** Returning Learner Worktable motion, stagger, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "returning-learner-worktable";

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

function _patchOvershootTravel(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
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
            },
          },
        },
      },
    },
  });
}

test("returning learner worktable guards travel easing and omits unmounted activity labels under large stagger", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchOvershootTravel();
  const overshootReport = fixtures.report(preset, input, overshootSource);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "people.learner",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "returnActivities.0.paperNumber",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );

  const largeStaggerSource = _patchTempoStagger(0.8, 3);
  const threeActivityInput = stockContracts[preset].fixtures[3].input;
  const slotIds = new Set(
    fixtures
      .slots(preset, threeActivityInput, largeStaggerSource)
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.equal(slotIds.has("returnActivities.0.label"), true);
  assert.equal(slotIds.has("returnActivities.2.label"), false);
  assert.equal(
    fixtures.report(preset, threeActivityInput, largeStaggerSource).ok,
    true,
  );
});

test("returning learner worktable detects foreground card occlusion at zero stagger while admitting single activity", () => {
  const zeroStagger = _patchTempoStagger(1, 0);
  const multiReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    zeroStagger,
  );
  assert.equal(multiReport.ok, false);
  assert.ok(
    multiReport.issues.some((issue) => {
      return issue.slotId === "returnActivities.0.paperNumber";
    }),
    JSON.stringify(multiReport.issues),
  );
  const singleInput = stockContracts[preset].fixtures[1].input;
  assert.equal(fixtures.report(preset, singleInput, zeroStagger).ok, true);
});

test("returning learner worktable attributes rough box and shape profiles honestly while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "people.learner", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBox,
        "returnActivities.0.paperNumber",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBox, "caption", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );

  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "people.teacher", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "returnActivities.0.paperNumber",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "caption", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 96);
  });
});

test("returning learner worktable attributes rough box and shape to kindLabel when activity label is whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const blankActivityInput = {
    ...base,
    returnActivities: [
      { ...base.returnActivities[0], label: "   " },
      ...base.returnActivities.slice(1),
    ],
  };
  const roughBox = fixtures.report(
    preset,
    blankActivityInput,
    _patchRoughSketch("box"),
  );
  const roughShape = fixtures.report(
    preset,
    blankActivityInput,
    _patchRoughSketch("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBox,
      "returnActivities.0.kindLabel",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughShape,
        "returnActivities.0.kindLabel",
        "sketch.shape",
      ),
    JSON.stringify([roughBox.issues, roughShape.issues]),
  );
});
