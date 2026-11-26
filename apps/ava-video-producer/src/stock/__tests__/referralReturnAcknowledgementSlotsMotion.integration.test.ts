/** Referral Return Acknowledgement motion, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgement.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const { classic, patchTheme, report } = ConsentReturnBallotShelfFixtures;
const PRESET = "referral-return-acknowledgement";

function _patchOvershoot(
  kind: "reveal" | "travel",
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return patchTheme({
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

const OVERSHOOT_CURVES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
];

test("referral-return-acknowledgement guards positive and negative overshoot reveal easing", () => {
  OVERSHOOT_CURVES.forEach((curve) => {
    const revealReport = report(
      PRESET,
      fixtures[1].input,
      _patchOvershoot("reveal", curve),
    );
    assert.equal(revealReport.ok, false);
    assert.ok(
      revealReport.issues.every((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
  });
});

test("referral-return-acknowledgement guards positive and negative travel easing differentially", () => {
  const attendedInput = {
    ...fixtures[1].input,
    referrals: [
      { id: "r1", personLabel: "AA", attended: true, acknowledged: true },
    ],
  };
  const staticLedger = new Set([
    "ledger.waiting.label",
    "ledger.attendedOpen.label",
    "ledger.closed.label",
  ]);
  OVERSHOOT_CURVES.forEach((curve) => {
    assert.equal(
      report(PRESET, fixtures[1].input, _patchOvershoot("travel", curve)).ok,
      true,
    );
    const travelReport = report(
      PRESET,
      attendedInput,
      _patchOvershoot("travel", curve),
    );
    assert.equal(travelReport.ok, false);
    assert.ok(
      travelReport.issues.some((issue) => {
        return (
          issue.slotId === "referrals.0.personLabel" &&
          issue.reason === "unsupported-geometry"
        );
      }),
    );
    assert.ok(
      travelReport.issues.every((issue) => {
        return !staticLedger.has(issue.slotId);
      }),
    );
  });
});

test("referral-return-acknowledgement spares whitespace slots under rough sketch and overshoot", () => {
  const source = patchTheme({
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
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankInput = {
    ...fixtures[1].input,
    sceneLabel: "   ",
    services: { referring: "   ", receiving: "   " },
    copy: { ...fixtures[1].input.copy, waiting: "   " },
  };
  const blankIds = new Set([
    "sceneLabel",
    "services.referring",
    "services.receiving",
    "ledger.waiting.label",
  ]);
  const checked = report(PRESET, blankInput, source);
  assert.deepEqual(
    checked.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("referral-return-acknowledgement remains valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    assert.equal(report(PRESET, fixtures[1].input, source).ok, true);
  });
});

test("referral-return-acknowledgement attributes rough box differentially", () => {
  const roughBox = report(
    PRESET,
    fixtures[1].input,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    roughBox.issues.some((issue) => {
      return (
        issue.slotId === "services.referring" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return (
        issue.slotId === "sceneLabel" || issue.slotId === "ledger.waiting.label"
      );
    }),
    false,
  );
});

test("referral-return-acknowledgement attributes rough shape differentially", () => {
  const roughShape = report(
    PRESET,
    fixtures[1].input,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    roughShape.issues.some((issue) => {
      return (
        issue.slotId === "ledger.attendedOpen.value" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return issue.slotId === "ledger.waiting.label";
    }),
    false,
  );
});

test("referral-return-acknowledgement admits extreme Classic overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "return-extreme-classic",
    label: "Return Extreme Classic",
    extends: "classic",
    other: {
      video: {
        atomic: { multiplier: { triple: 3 } },
        semantic: {
          sketch: {
            box: "$sketch.profile.rough",
            shape: "$sketch.profile.rough",
          },
          stroke: { scale: "$atomic.multiplier.triple" },
          corner: { scale: "$atomic.multiplier.triple" },
        },
      },
    },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: extremeClassic.id,
      patches: [],
      documents: [extremeClassic],
    },
    overrideIds: [],
  });
  assert.equal(makeResolvedVideoThemeFromSource(classic()).id, "classic");
  assert.equal(report(PRESET, DEFAULT_INPUT, source).ok, true);
});
