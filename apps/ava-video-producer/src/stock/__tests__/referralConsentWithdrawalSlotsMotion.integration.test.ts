/** Referral Consent Withdrawal motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DEFAULT_INPUT } from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { patchTheme, report } = ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

test("referral-consent-withdrawal guards overshooting entrance easing on animated slots", () => {
  const source = patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.2, -0.4, 0.8, 1.4] } },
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
  const checked = report(PRESET, DEFAULT_INPUT, source);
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
      return issue.reason === "unsupported-geometry";
    }),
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

test("referral-consent-withdrawal attributes rough box only to box-bounded slots", () => {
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

test("referral-consent-withdrawal attributes rough shape only to shape-neighboring slots", () => {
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
  assert.equal(
    makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE).id,
    "classic",
  );
  assert.equal(report(PRESET, DEFAULT_INPUT, source).ok, true);
});
