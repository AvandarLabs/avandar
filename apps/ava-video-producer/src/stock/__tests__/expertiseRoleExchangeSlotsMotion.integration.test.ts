import assert from "node:assert/strict";
import test from "node:test";
/** Expertise Role Exchange motion easing, tempo, and rough checks. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getExpertiseRoleExchangeTimelineFromTheme } from "../presets/ExpertiseRoleExchange/getExpertiseRoleExchangeTextSlots/getExpertiseRoleExchangeTimelineFromTheme";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "expertise-role-exchange";

type HandParityOptions = {
  input: (typeof stockContracts)[typeof preset]["defaultInput"];
  source: ReturnType<typeof fixtures.theme>;
  frame: number;
  personIndex: 0 | 1;
};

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

function _extractTransferHand(
  svg: string,
  personId: string,
): { cx: number; cy: number } {
  const match = (svg.match(/<circle\b[^>]*>/g) ?? []).find((tag) => {
    return (
      tag.includes('data-transfer-hand="true"') &&
      tag.includes(`data-person-id="${personId}"`)
    );
  });
  assert.ok(match, `missing transfer hand circle for ${personId}`);
  const cxMatch = /cx="([^"]+)"/.exec(match);
  const cyMatch = /cy="([^"]+)"/.exec(match);
  assert.ok(cxMatch && cyMatch, `missing cx/cy in ${match}`);
  return { cx: Number(cxMatch[1]), cy: Number(cyMatch[1]) };
}

function _assertTransferHandParity(options: Readonly<HandParityOptions>): {
  handX: number;
  handY: number;
  peopleVisible: [boolean, boolean];
} {
  const { input, source, frame, personIndex } = options;
  const pose = getExpertiseRoleExchangeTimelineFromTheme(
    input,
    makeResolvedVideoThemeFromSource(source),
  )
    .filter((entry) => {
      return entry.frame <= frame;
    })
    .at(-1);
  assert.ok(pose, `missing pose at frame ${frame}`);
  const svgHand = _extractTransferHand(
    fixtures.render(preset, input, source, frame),
    input.people[personIndex].id,
  );
  const hand = pose.hands[personIndex];
  assert.ok(
    Math.abs(hand.handX - svgHand.cx) < 1e-3 &&
      Math.abs(hand.handY - svgHand.cy) < 1e-3,
    `frame ${frame} hand mismatch`,
  );
  return { ...hand, peopleVisible: pose.peopleVisible };
}

function _patchVideo(
  video: Readonly<Record<string, unknown>>,
  font = "figtreeStudio",
): ReturnType<typeof fixtures.theme> {
  return fixtures.patchTheme({ font, patch: { other: { video } } });
}

test("expertise role exchange rejects uncertified travel, entrance, exit, and reveal easings while admitting valid tempo", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const easingCases = [
    { field: "motion.travel.easing", slotId: "topics.0.active", key: "travel" },
    {
      field: "motion.entrance.easing",
      slotId: "topics.0.active",
      key: "entrance",
    },
    {
      field: "motion.exit.easing",
      slotId: "people.0.demonstrates",
      key: "exit",
    },
    { field: "motion.reveal.easing", slotId: "closingLabel", key: "reveal" },
  ] as const;
  easingCases.forEach(({ field, slotId, key }) => {
    const source = _patchVideo({
      atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
      semantic: {
        motion: {
          easingProfile: "authored",
          [key]: { easing: "$atomic.easing.overshoot" },
        },
      },
    });
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(report.ok, false, field);
    assert.ok(_hasUnsupportedGeometry(report, slotId, field), field);
    assert.throws(() => {
      return fixtures.render(preset, defaultInput, source, 120);
    });
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchVideo({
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
    });
    assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
    [50, 88, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, defaultInput, source, frame);
      });
    });
  });
});

test("expertise role exchange attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(
    preset,
    input,
    _patchVideo({ semantic: { sketch: { box: "$sketch.profile.rough" } } }),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "topics.0.active", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "closingLabel", "sketch.box"),
  );

  const roughShape = fixtures.report(
    preset,
    input,
    _patchVideo({ semantic: { sketch: { shape: "$sketch.profile.rough" } } }),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "people.0.demonstrates",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShape, "topics.0.active", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "closingLabel", "sketch.shape"),
  );

  const classicExtreme = _patchVideo(
    {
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
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 120);
  });
});

test("expertise role exchange matches Motion.ramp for zero-duration panel and reveal ramps", () => {
  const input = stockContracts[preset].defaultInput;
  const zeroSource = _patchVideo(
    {
      atomic: { duration: { instant: 0 } },
      semantic: {
        motion: {
          panel: "$atomic.duration.instant",
          reveal: { duration: "$atomic.duration.instant" },
        },
      },
    },
    "inter",
  );
  const frame0 = getExpertiseRoleExchangeTimelineFromTheme(
    input,
    makeResolvedVideoThemeFromSource(zeroSource),
  ).find(propEq("frame", 0));
  assert.ok(frame0?.worktableVisible && frame0.toolVisible);
  assert.ok(frame0.peopleVisible[0] && frame0.peopleVisible[1]);
  assert.equal(fixtures.report(preset, input, zeroSource).ok, true);
  [0, 88, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroSource, frame);
    });
  });
});

test("expertise role exchange matches rendered exit-eased hand release and stagger arm-sweep boundary", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, defaultInput, interSource).ok, true);
  _assertTransferHandParity({
    input: defaultInput,
    source: interSource,
    frame: 96,
    personIndex: 0,
  });

  const delayedExitSource = _patchVideo(
    {
      atomic: {
        duration: { longStagger: 120 },
        easing: { lateExit: [0.95, 0, 1, 0.05] },
      },
      semantic: {
        motion: {
          easingProfile: "authored",
          exit: { easing: "$atomic.easing.lateExit" },
          stagger: { list: "$atomic.duration.longStagger" },
        },
      },
    },
    "inter",
  );
  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.equal(
    fixtures.report(preset, changedInput, delayedExitSource).ok,
    true,
  );
  _assertTransferHandParity({
    input: changedInput,
    source: delayedExitSource,
    frame: 102,
    personIndex: 1,
  });
  assert.equal(
    fixtures.report(preset, defaultInput, delayedExitSource).ok,
    true,
  );
  const sweepPose = _assertTransferHandParity({
    input: defaultInput,
    source: delayedExitSource,
    frame: 101,
    personIndex: 0,
  });
  assert.equal(sweepPose.peopleVisible[1], false);
  assert.ok(sweepPose.handX > 550);
});
