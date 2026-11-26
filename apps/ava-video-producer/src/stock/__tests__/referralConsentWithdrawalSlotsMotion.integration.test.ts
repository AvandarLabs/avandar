/** Referral Consent Withdrawal motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const { classic, patchTheme, report } = ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

function _patchOvershootEntrance(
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
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("referral-consent-withdrawal guards positive and negative overshoot entrance easing differentially", () => {
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  const shieldedIds = new Set([
    "labels.example",
    "people.participant",
    "permissions.1.recipient",
    "plannedContacts.1.label",
    "priorRecords.0.summary",
  ]);
  curves.forEach((curve) => {
    const checked = report(
      PRESET,
      DEFAULT_INPUT,
      _patchOvershootEntrance(curve),
    );
    assert.equal(checked.ok, false);
    assert.ok(
      checked.issues.some((issue) => {
        return (
          issue.slotId === "plannedContacts.0.label" &&
          issue.reason === "unsupported-geometry"
        );
      }),
    );
    assert.ok(
      checked.issues.every((issue) => {
        return (
          issue.reason === "unsupported-geometry" &&
          !shieldedIds.has(issue.slotId)
        );
      }),
    );
  });
});

test("referral-consent-withdrawal spares whitespace slots under rough sketch and overshoot", () => {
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
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankInput = {
    ...fixtures[1].input,
    labels: { ...fixtures[1].input.labels, example: "   ", history: "   " },
    people: { participant: "   ", worker: "   " },
  };
  const blankIds = new Set([
    "labels.example",
    "labels.history",
    "people.participant",
    "people.worker",
  ]);
  const checked = report(PRESET, blankInput, source);
  assert.deepEqual(
    checked.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("referral-consent-withdrawal remains valid across slow and fast tempo extremes", () => {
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
    assert.equal(report(PRESET, DEFAULT_INPUT, source).ok, true);
  });
});

test("referral-consent-withdrawal attributes rough box differentially", () => {
  const roughBox = report(
    PRESET,
    DEFAULT_INPUT,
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
        issue.slotId === "permissions.0.recipient" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "labels.example";
    }),
    false,
  );
});

test("referral-consent-withdrawal attributes rough shape differentially", () => {
  const roughShape = report(
    PRESET,
    DEFAULT_INPUT,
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
        issue.slotId === "people.worker" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return (
        issue.slotId === "labels.example" ||
        issue.slotId === "permissions.0.recipient" ||
        issue.slotId === "priorRecords.0.summary"
      );
    }),
    false,
  );
});

test("referral-consent-withdrawal admits extreme Classic theme overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "consent-extreme-classic",
    label: "Consent Extreme Classic",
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
