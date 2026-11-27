/** Shared Workshop Booking motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedWorkshopBooking/SharedWorkshopBooking.schema";

const preset = "shared-workshop-booking";
const OVERSHOOT_CURVES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
];

function _createMovingClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    requests: [
      {
        id: "a",
        participant: "Demo maker A",
        requestedSlotId: "c",
        agreedSlotId: "c",
      },
      {
        id: "b",
        participant: "Demo maker B",
        requestedSlotId: "b",
        agreedSlotId: null,
      },
      {
        id: "c",
        participant: "Demo maker C",
        requestedSlotId: "b",
        agreedSlotId: null,
      },
    ],
    labels: { ...base.labels, unresolved: "Open" },
    showOriginalRequests: false,
    showUsageTurns: true,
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
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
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

test("shared-workshop-booking attributes shifted obstacles to travel on stripNumber and personNumber", () => {
  const badgeInput: Input = {
    ..._createMovingClearInput(),
    showUsageTurns: false,
  };
  assert.equal(fixtures.report(preset, badgeInput).ok, true);
  OVERSHOOT_CURVES.forEach((curve) => {
    const report = fixtures.report(
      preset,
      badgeInput,
      _patchOvershoot("travel", curve),
    );
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "requests.0.stripNumber",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "requests.0.personNumber",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "requests.1.stripNumber",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "requests.1.personNumber",
          "motion.travel.easing",
        ),
    );
  });
});

test("shared-workshop-booking guards positive and negative overshoot travel differentially and admits tempos", () => {
  const moving = _createMovingClearInput();
  OVERSHOOT_CURVES.forEach((curve) => {
    const source = _patchOvershoot("travel", curve);
    const report = fixtures.report(preset, moving, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "requests.0.stripNumber",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "labels.unresolved",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "machine.label",
          "motion.travel.easing",
        ),
    );
    assert.throws(() => {
      return fixtures.render(preset, moving, source, 115);
    });
  });
  const noUseInput: Input = { ...moving, showUsageTurns: false };
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, noUseInput, source).ok, true);
    [20, 86, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, noUseInput, source, frame);
      });
    });
  });
});

test("shared-workshop-booking spares whitespace slots under rough sketch and overshoot", () => {
  const moving = _createMovingClearInput();
  const blankInput: Input = {
    ...moving,
    labels: { ...moving.labels, agreed: "   ", unresolved: "   " },
    machine: { ...moving.machine, label: "   " },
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
    "labels.agreed",
    "labels.unresolved",
    "machine.label",
  ]);
  const report = fixtures.report(preset, blankInput, source);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("shared-workshop-booking attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = _createMovingClearInput();
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "requests.0.stripNumber", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "labels.unresolved", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "labels.example", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "machine.label", "sketch.box"),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "labels.agreed", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "machine.label", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "timeSlots.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "labels.example", "sketch.shape"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 115);
  });
});
