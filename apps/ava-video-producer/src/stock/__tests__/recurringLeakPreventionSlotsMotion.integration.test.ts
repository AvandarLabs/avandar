/** Recurring Leak Prevention motion easing, tempo, and rough-profile tests. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getRecurringLeakPreventionTextSlots } from "../presets/RecurringLeakPrevention/getRecurringLeakPreventionTextSlots/getRecurringLeakPreventionTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RecurringLeakPrevention/RecurringLeakPrevention.schema";

const preset = "recurring-leak-prevention";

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

test("recurring leak prevention rejects uncertified travel and reveal easings while admitting valid tempo", () => {
  const minimalInput: Input = {
    ...stockContracts[preset].defaultInput,
    retest: "not-tested",
    showPhaseCaptions: false,
  };
  const travelOvershoot = fixtures.patchTheme({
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
  const travelReport = fixtures.report(preset, minimalInput, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "workerLabel",
      "motion.travel.easing",
    ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, minimalInput, travelOvershoot, 90);
  });

  const revealOvershoot = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { undershoot: [0.3, -1, 0.7, 1] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              reveal: { easing: "$atomic.easing.undershoot" },
            },
          },
        },
      },
    },
  });
  const revealReport = fixtures.report(preset, minimalInput, revealOvershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "labels.untested",
      "motion.reveal.easing",
    ),
    JSON.stringify(revealReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, minimalInput, revealOvershoot, 90);
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoTheme = fixtures.patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    const report = fixtures.report(preset, minimalInput, tempoTheme);
    assert.equal(report.ok, true, `${tempo}:${JSON.stringify(report.issues)}`);
    [0, 50, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, minimalInput, tempoTheme, frame);
      });
    });
  });
});

test("recurring leak prevention attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxTheme = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxReport = fixtures.report(preset, input, roughBoxTheme);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "workerLabel", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughBoxTheme, 50);
  });

  const roughShapeTheme = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeReport = fixtures.report(preset, input, roughShapeTheme);
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "fixtureLabel", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughShapeTheme, 50);
  });

  const classicExtreme = fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavyTray: 12 },
            multiplier: { double: 2 },
            tempo: { fast: 1.5 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: {
              emphasis: "$atomic.strokeWidth.heavyTray",
              scale: "$atomic.multiplier.double",
            },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.fast",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 50);
  });
});

test("recurring leak prevention enforces zero-duration whip, hero, and reveal edges", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    repair: { label: "Tighten the joint", gesture: "tighten" },
  };
  const zeroDurationTheme = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { duration: { instant: 0 } },
          semantic: {
            motion: {
              whip: "$atomic.duration.instant",
              hero: "$atomic.duration.instant",
              reveal: { duration: "$atomic.duration.instant" },
            },
          },
        },
      },
    },
  });
  const report = fixtures.report(preset, input, zeroDurationTheme);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 39, 63, 107, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroDurationTheme, frame);
    });
  });
  const normalSlot = fixtures
    .slots(preset, input, fixtures.theme("figtreeStudio"))
    .find((slot) => {
      return slot.slotId === "labels.containment";
    });
  const zeroSlot = fixtures
    .slots(preset, input, zeroDurationTheme)
    .find((slot) => {
      return slot.slotId === "labels.containment";
    });
  assert.ok(normalSlot?.availableBounds && zeroSlot?.availableBounds);
  const normalRight =
    normalSlot.availableBounds.x + normalSlot.availableBounds.width;
  const zeroRight = zeroSlot.availableBounds.x + zeroSlot.availableBounds.width;
  assert.ok(
    zeroRight < normalRight && zeroRight <= 631,
    `expected zero reveal duration to clamp containment right edge (${zeroRight} vs ${normalRight})`,
  );
});

test("recurring leak prevention falls back omitted reveal.duration to motion.panel", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    retest: "not-tested",
    showPhaseCaptions: true,
  };
  const resolvedBase = makeResolvedVideoThemeFromSource(
    fixtures.patchTheme({
      font: "figtreeStudio",
      patch: {
        other: {
          video: {
            atomic: {
              strokeWidth: { heavyWave: 12 },
              multiplier: { double: 2 },
            },
            semantic: {
              stroke: {
                emphasis: "$atomic.strokeWidth.heavyWave",
                scale: "$atomic.multiplier.double",
              },
            },
          },
        },
      },
    }),
  );
  const slots = getRecurringLeakPreventionTextSlots({
    input,
    theme: {
      ...resolvedBase,
      semantic: {
        ...resolvedBase.semantic,
        motion: {
          ...resolvedBase.semantic.motion,
          panel: 9,
          reveal: {
            ...resolvedBase.semantic.motion.reveal,
            duration: undefined,
          },
        },
      },
    },
  });
  const containment = slots.find((slot) => {
    return slot.slotId === "labels.containment";
  });
  const untested = slots.find((slot) => {
    return slot.slotId === "labels.untested";
  });
  assert.ok(containment?.availableBounds && untested?.availableBounds);
  assert.equal(
    containment.availableBounds.x + containment.availableBounds.width,
    960,
  );
  assert.ok(
    untested.availableBounds.y < 440,
    `expected untested top ${untested.availableBounds.y} to clear frames 0..62 wave`,
  );
});
