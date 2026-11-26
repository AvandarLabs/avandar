/** Minimum Count Map Suppression motion, tempo, and sketch geometry checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression.schema";

const preset = "minimum-count-map-suppression";
const OVERSHOOTS = [
  ["positive", [0.3, 2, 0.6, 2]],
  ["negative", [0.3, -1, 0.6, -1]],
] as const;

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
  kind: "reveal" | "travel",
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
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
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertOvershootDirection(
  defaultInput: Readonly<Input>,
  swappedInput: Readonly<Input>,
  direction: string,
  bezier: readonly [number, number, number, number],
): void {
  const travel = fixtures.report(
    preset,
    defaultInput,
    _patchOvershoot("travel", bezier),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      travel,
      "cells.1.public.count",
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(travel, "copy.context", "motion.travel.easing"),
    `travel/${direction}:${JSON.stringify(travel.issues)}`,
  );
  const reveal = fixtures.report(
    preset,
    swappedInput,
    _patchOvershoot("reveal", bezier),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      reveal,
      "cells.0.public.count",
      "motion.reveal.easing",
    ) &&
      !_hasUnsupportedGeometry(reveal, "copy.context", "motion.reveal.easing"),
    `reveal/${direction}:${JSON.stringify(reveal.issues)}`,
  );
}

test("minimum count map suppression guards positive and negative travel and shutter reveal overshoot", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const swappedInput: Input = {
    ...defaultInput,
    cells: [
      defaultInput.cells[1],
      defaultInput.cells[0],
      defaultInput.cells[2],
      defaultInput.cells[3],
    ],
  };
  OVERSHOOTS.forEach(([direction, bezier]) => {
    _assertOvershootDirection(defaultInput, swappedInput, direction, bezier);
  });
});

test("minimum count map suppression admits slower and faster valid tempos", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotThrow(() => {
      return fixtures.render(preset, defaultInput, source, 121);
    });
  });
});

test("minimum count map suppression attributes rough box differentially and admits Classic", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const boxReport = fixtures.report(preset, defaultInput, _patchSketch("box"));
  assert.equal(boxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(boxReport, "labels.local", "sketch.box") &&
      _hasUnsupportedGeometry(boxReport, "minimum", "sketch.box") &&
      _hasUnsupportedGeometry(boxReport, "cells.0.local.label", "sketch.box") &&
      _hasUnsupportedGeometry(
        boxReport,
        "cells.1.public.count",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(boxReport, "copy.context", "sketch.box") &&
      !_hasUnsupportedGeometry(boxReport, "copy.before", "sketch.box"),
    JSON.stringify(boxReport.issues),
  );
  const classicExtreme = _createClassicExtreme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 121);
  });
});

function _createWideLabelInput(input: Input): Input {
  return {
    ...input,
    cells: input.cells.map((cell) => {
      return { ...cell, label: "District Name AA" };
    }),
  };
}

test("minimum count map suppression attributes rough shape only where symbols tighten slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const shapeSource = _patchSketch("shape");
  const defaultShape = fixtures.report(preset, defaultInput, shapeSource);
  assert.equal(defaultShape.ok, false);
  const defaultCheck =
    _hasUnsupportedGeometry(
      defaultShape,
      "cells.2.public.count",
      "sketch.shape",
    ) &&
    !_hasUnsupportedGeometry(
      defaultShape,
      "cells.1.public.label",
      "sketch.shape",
    ) &&
    !_hasUnsupportedGeometry(
      defaultShape,
      "cells.0.local.label",
      "sketch.shape",
    );
  assert.ok(defaultCheck, JSON.stringify(defaultShape.issues));
  const wideShape = fixtures.report(
    preset,
    _createWideLabelInput(defaultInput),
    shapeSource,
  );
  const expected = [
    "cells.0.public.label",
    "cells.2.public.label",
    "cells.3.public.label",
  ];
  assert.ok(
    expected.every((id) => {
      return _hasUnsupportedGeometry(wideShape, id, "sketch.shape");
    }),
    JSON.stringify(wideShape.issues),
  );
  assert.equal(
    _hasUnsupportedGeometry(wideShape, "cells.1.public.label", "sketch.shape"),
    false,
  );
});

test("minimum count map suppression skips rough box diagnostics on blank cell labels", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const blankInput: Input = {
    ...defaultInput,
    cells: defaultInput.cells.map((cell, index) => {
      return index === 0 ? { ...cell, label: "" } : cell;
    }),
  };
  const report = fixtures.report(preset, blankInput, _patchSketch("box"));
  assert.equal(report.ok, false);
  assert.equal(
    _hasUnsupportedGeometry(report, "cells.0.local.label", "sketch.box"),
    false,
  );
  assert.equal(
    _hasUnsupportedGeometry(report, "cells.0.public.label", "sketch.box"),
    false,
  );
  assert.equal(
    _hasUnsupportedGeometry(report, "cells.1.local.label", "sketch.box"),
    true,
  );
});
