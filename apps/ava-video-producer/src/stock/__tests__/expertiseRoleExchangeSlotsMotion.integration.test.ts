/** Expertise Role Exchange motion easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getExpertiseRoleExchangeTimelineFromTheme } from "../presets/ExpertiseRoleExchange/getExpertiseRoleExchangeTextSlots/getExpertiseRoleExchangeTimelineFromTheme";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "expertise-role-exchange";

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

test("expertise role exchange rejects uncertified travel, entrance, exit, and reveal easings while admitting valid tempo", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const easingCases = [
    {
      field: "motion.travel.easing",
      slotId: "topics.0.active",
      motion: {
        easingProfile: "authored" as const,
        travel: { easing: "$atomic.easing.overshoot" },
      },
    },
    {
      field: "motion.entrance.easing",
      slotId: "topics.0.active",
      motion: {
        easingProfile: "authored" as const,
        entrance: { easing: "$atomic.easing.overshoot" },
      },
    },
    {
      field: "motion.exit.easing",
      slotId: "people.0.demonstrates",
      motion: {
        easingProfile: "authored" as const,
        exit: { easing: "$atomic.easing.overshoot" },
      },
    },
    {
      field: "motion.reveal.easing",
      slotId: "closingLabel",
      motion: {
        easingProfile: "authored" as const,
        reveal: { easing: "$atomic.easing.overshoot" },
      },
    },
  ];
  easingCases.forEach(({ field, slotId, motion }) => {
    const source = fixtures.patchTheme({
      patch: {
        other: {
          video: {
            atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
            semantic: { motion },
          },
        },
      },
    });
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(report.ok, false, field);
    assert.ok(
      _hasUnsupportedGeometry(report, slotId, field),
      `${field}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, defaultInput, source, 120);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = fixtures.patchTheme({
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
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(
      report.ok,
      true,
      `${tempo}/${staggerScale}:${JSON.stringify(report.issues)}`,
    );
    [50, 88, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, defaultInput, source, frame);
      });
    });
  });
});

test("expertise role exchange attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    fixtures.patchTheme({
      patch: {
        other: {
          video: {
            semantic: { sketch: { box: "$sketch.profile.rough" } },
          },
        },
      },
    }),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "topics.0.active", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "closingLabel", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    fixtures.patchTheme({
      patch: {
        other: {
          video: {
            semantic: { sketch: { shape: "$sketch.profile.rough" } },
          },
        },
      },
    }),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "people.0.demonstrates",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "topics.0.active",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "closingLabel",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = fixtures.patchTheme({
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
            },
          },
        },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 120);
  });
});

test("expertise role exchange matches Motion.ramp for zero-duration panel and reveal ramps", () => {
  const input = stockContracts[preset].defaultInput;
  const zeroDurationSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { duration: { instant: 0 } },
          semantic: {
            motion: {
              panel: "$atomic.duration.instant",
              reveal: { duration: "$atomic.duration.instant" },
            },
          },
        },
      },
    },
  });
  const resolved = makeResolvedVideoThemeFromSource(zeroDurationSource);
  const timeline = getExpertiseRoleExchangeTimelineFromTheme(input, resolved);
  const frame0 = timeline.find((pose) => {
    return pose.frame === 0;
  });
  assert.ok(frame0, "timeline includes frame 0");
  assert.equal(frame0.worktableVisible, true);
  assert.equal(frame0.toolVisible, true);
  assert.equal(frame0.peopleVisible[0], true);
  assert.equal(frame0.peopleVisible[1], true);

  const report = fixtures.report(preset, input, zeroDurationSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 88, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroDurationSource, frame);
    });
  });
});
