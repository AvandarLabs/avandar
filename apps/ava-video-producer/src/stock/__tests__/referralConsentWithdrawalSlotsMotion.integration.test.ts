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
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const { classic, patchDataText, patchTheme, report } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

const FOREGROUND_CONTACT_OVERLAP_INPUT = {
  people: { participant: "", worker: "" },
  permissions: [
    {
      id: "p0",
      recipient: "Dest A",
      purpose: "W".repeat(27),
      withdrawn: false,
    },
    { id: "p1", recipient: "", purpose: "", withdrawn: true },
  ],
  plannedContacts: [{ id: "c0", permissionId: "p1", label: "" }],
  priorRecords: [],
  labels: { permitted: "", withdrawn: "", held: "", history: "", example: "" },
  showPurpose: true,
};

function _hasIssue(
  checked: Readonly<TextFitReport>,
  slotId: string,
  reason?: string,
  field?: string,
): boolean {
  return checked.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      (reason === undefined || issue.reason === reason) &&
      (field === undefined || issue.field === field)
    );
  });
}

function _patchOvershootEntrance(
  curve: readonly [number, number, number, number],
  wideBoldData = false,
): VideoThemeSource {
  const dataPatch = wideBoldData
    ? {
        graphic: {
          data: {
            family: "$atomic.fontFamily.selected",
            size: "$fontSizes.3xs",
            weight: "$atomic.fontWeight.bold",
            lineHeight: "$lineHeights.selected",
            letterSpacing: "$atomic.letterSpacing.selected",
            color: "$color.text",
          },
        },
      }
    : undefined;
  return patchTheme({
    ...(wideBoldData ? { font: "inter", lineHeight: 1.5 } : {}),
    patch: {
      other: {
        video: {
          atomic: {
            ...(wideBoldData ? { letterSpacing: { selected: 0.32 } } : {}),
            easing: { overshoot: [...curve] },
          },
          semantic: {
            ...(dataPatch ? { text: dataPatch } : {}),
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("referral-consent-withdrawal guards positive and negative overshoot entrance easing differentially", () => {
  const shieldedIds = new Set([
    "labels.example",
    "people.participant",
    "plannedContacts.1.label",
    "priorRecords.0.summary",
  ]);
  const positive = report(
    PRESET,
    DEFAULT_INPUT,
    _patchOvershootEntrance([0.3, 2, 0.6, 2]),
  );
  const negative = report(
    PRESET,
    DEFAULT_INPUT,
    _patchOvershootEntrance([0.3, -1, 0.6, -1]),
  );
  [positive, negative].forEach((checked) => {
    assert.equal(checked.ok, false);
    assert.ok(
      _hasIssue(checked, "plannedContacts.0.label", "unsupported-geometry"),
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
  assert.equal(
    _hasIssue(positive, "permissions.1.recipient", "unsupported-geometry"),
    false,
  );
  assert.ok(
    _hasIssue(negative, "permissions.1.recipient", "unsupported-geometry"),
  );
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
  const roughBox = report(PRESET, DEFAULT_INPUT, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasIssue(roughBox, "permissions.0.recipient", "unsupported-geometry"),
  );
  assert.equal(_hasIssue(roughBox, "labels.example"), false);
});

test("referral-consent-withdrawal attributes rough shape differentially", () => {
  const roughShape = report(PRESET, DEFAULT_INPUT, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(_hasIssue(roughShape, "people.worker", "unsupported-geometry"));
  assert.equal(_hasIssue(roughShape, "labels.example"), false);
  assert.equal(_hasIssue(roughShape, "permissions.0.recipient"), false);
  assert.equal(_hasIssue(roughShape, "priorRecords.0.summary"), false);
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

test("referral-consent-withdrawal rejects negative entrance overshoot colliding with non-withdrawn purpose", () => {
  const smooth = patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 1.5,
    letterSpacing: 0.32,
  });
  assert.equal(
    report(PRESET, FOREGROUND_CONTACT_OVERLAP_INPUT, smooth).ok,
    true,
  );
  const checked = report(
    PRESET,
    FOREGROUND_CONTACT_OVERLAP_INPUT,
    _patchOvershootEntrance([0.3, -1, 0.6, -1], true),
  );
  assert.equal(checked.ok, false);
  assert.ok(
    _hasIssue(
      checked,
      "permissions.0.purpose",
      "unsupported-geometry",
      "motion.entrance.easing",
    ),
  );
  assert.equal(_hasIssue(checked, "permissions.0.recipient"), false);
});
