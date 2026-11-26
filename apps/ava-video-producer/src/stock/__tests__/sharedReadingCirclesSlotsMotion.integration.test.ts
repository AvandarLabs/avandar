/** Shared Reading Circles motion easing, tempo, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "shared-reading-circles";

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
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("shared reading circles guards travel, entrance, and exit easing and admits valid tempos", () => {
  const input = stockContracts[preset].defaultInput;
  (["travel", "entrance", "exit"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "readingGroups.0.bookKey",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "learners.0.badge",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 100);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [44, 100, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("shared reading circles attributes rough shape only to shape-bounded slots and ignores rough box", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, true, JSON.stringify(roughBox.issues));

  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "readingGroups.0.bookKey",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShape, "learners.0.badge", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "caption", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 100);
  });
});

test("shared reading circles attributes rough shape to pageLabel when intervening book label is whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const blankBookLabelInput = {
    ...base,
    books: [{ ...base.books[0], label: "   " }, ...base.books.slice(1)],
  };
  const roughShape = fixtures.report(
    preset,
    blankBookLabelInput,
    _patchRoughSketch("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "readingGroups.0.pageLabel",
      "sketch.shape",
    ),
    JSON.stringify(roughShape.issues),
  );
});

test("shared reading circles attributes rough shape and travel/exit easing to roster numbers and book labels", () => {
  const base = stockContracts[preset].defaultInput;
  const roughShape = fixtures.report(preset, base, _patchRoughSketch("shape"));
  const travel = fixtures.report(preset, base, _patchOvershoot("travel"));
  const exit = fixtures.report(preset, base, _patchOvershoot("exit"));
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "learners.0.number", "sketch.shape") &&
      _hasUnsupportedGeometry(
        travel,
        "learners.0.number",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        exit,
        "readingGroups.0.bookLabel",
        "motion.exit.easing",
      ),
    JSON.stringify([roughShape.issues, travel.issues, exit.issues]),
  );
});

test("shared reading circles attributes rough shape and travel easing to readers heading when roster label is whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const blankRosterInput = {
    ...base,
    learners: [
      { ...base.learners[0], label: "   " },
      ...base.learners.slice(1),
    ],
  };
  const rough = fixtures.report(
    preset,
    blankRosterInput,
    _patchRoughSketch("shape"),
  );
  const travel = fixtures.report(
    preset,
    blankRosterInput,
    _patchOvershoot("travel"),
  );
  assert.ok(
    _hasUnsupportedGeometry(rough, "labels.readers", "sketch.shape") &&
      _hasUnsupportedGeometry(travel, "labels.readers", "motion.travel.easing"),
    JSON.stringify([rough.issues, travel.issues]),
  );
});
