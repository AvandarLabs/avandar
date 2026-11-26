/** Referral Return Acknowledgement face, marker, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgement.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-return-acknowledgement";

function _patchDataStroke(
  font: string,
  lineHeight: number,
  strokeWidth: number,
): VideoThemeSource {
  return patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: { strokeWidth: { textStroke: strokeWidth } },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.textStroke",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("referral-return-acknowledgement separates faces on referring service wrap height", () => {
  const input = {
    ...fixtures[1].input,
    services: { referring: "W".repeat(24), receiving: "Receiving" },
  };
  const mono = report(
    PRESET,
    input,
    patchDataText({
      font: "jetbrainsMono",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.7,
    }),
  );
  const inter = report(
    PRESET,
    input,
    patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.7,
    }),
  );
  assert.equal(mono.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(
    inter.issues.some((issue) => {
      return (
        issue.slotId === "services.referring" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("referral-return-acknowledgement detects attended person label crossing state marker", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const waiting = report(
    PRESET,
    {
      ...fixtures[1].input,
      referrals: [
        {
          id: "r1",
          personLabel: "Person A",
          attended: false,
          acknowledged: false,
        },
      ],
    },
    source,
  );
  const attended = report(
    PRESET,
    {
      ...fixtures[1].input,
      referrals: [
        {
          id: "r1",
          personLabel: "Person A",
          attended: true,
          acknowledged: false,
        },
      ],
    },
    source,
  );
  assert.equal(waiting.ok, true);
  assert.equal(attended.ok, false);
  assert.ok(
    attended.issues.some((issue) => {
      return (
        issue.slotId === "referrals.0.personLabel" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("referral-return-acknowledgement enforces obstacle-free text-to-text clearance under referring service", () => {
  const baseInput = {
    ...fixtures[1].input,
    services: { referring: "W".repeat(24), receiving: "Service" },
    referrals: [
      { id: "r1", personLabel: "", attended: false, acknowledged: false },
    ],
  };
  const stroked = _patchDataStroke("inter", 1.5, 6);
  const passingControl = report(PRESET, baseInput, stroked);
  const collidingPair = report(
    PRESET,
    {
      ...baseInput,
      referrals: [
        {
          id: "r1",
          personLabel: "Person A",
          attended: false,
          acknowledged: false,
        },
      ],
    },
    stroked,
  );
  assert.equal(passingControl.ok, true);
  assert.equal(collidingPair.ok, false);
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "services.referring" &&
        issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "referrals.0.personLabel" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("referral-return-acknowledgement clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [
    DEFAULT_INPUT,
    fixtures[1].input,
    fixtures[2].input,
    fixtures[4].input,
  ].forEach((input) => {
    const declared = slots(PRESET, input, extremeSource);
    assert.ok(
      declared.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const checked = report(PRESET, input, extremeSource);
    assert.equal(checked.ok, false);
    assert.deepEqual(
      checked.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
