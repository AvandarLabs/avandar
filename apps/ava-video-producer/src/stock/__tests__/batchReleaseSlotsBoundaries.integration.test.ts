/** Geometry, face-boundary, and clearance regressions for Batch Release. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { BatchRelease } from "../presets/BatchRelease/BatchRelease";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";

const preset = "batch-release";

function _patchSource(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

test("batch release rejects missing glyphs in preflight and checked drawing while ignoring disabled item labels", () => {
  const base = stockContracts[preset].defaultInput;
  const hiddenInput = {
    ...base,
    showItemLabels: false,
    batches: [
      {
        ...base.batches[0],
        items: base.batches[0].items.map((item, index) => {
          return index === 0 ? { ...item, label: "界" } : item;
        }),
      },
    ],
  };
  assert.equal(fixtures.report(preset, hiddenInput).ok, true);
  const badInput = { ...base, boundaryLabel: "界" };
  assert.deepEqual(
    fixtures.report(preset, badInput).issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["boundaryLabel", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, badInput);
  }, /boundaryLabel/);
  [
    {},
    { ...base, batches: [] },
    { ...base, intakeLabel: "" },
    {
      ...base,
      batches: [
        {
          ...base.batches[0],
          items: [
            { id: "batch-a", label: "A" },
            { id: "other", label: "B" },
          ],
        },
      ],
    },
  ].forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("batch release same-input face boundary passes Mono and rejects Figtree in preflight and drawing", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    boundaryLabel: "W".repeat(20),
  };
  const source = (font: string) => {
    return _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      font,
      2.1,
    );
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const report = fixtures.report(preset, input, source("figtreeStudio"));
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["boundaryLabel", "height-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(BatchRelease, {
          id: "batch-face-boundary",
          input,
          frame: 150,
          accent: "#65e2bf",
        }),
      }),
    );
  }, /boundaryLabel/);
});

test("batch release envelope label reserves member outline stroke and rough-box clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineInput = {
    ...base,
    batches: [{ ...base.batches[0], label: "WWWWWWWWWWWWWWWWWW" }],
  };
  const thickOutline = _patchSource(
    {
      stroke: { default: 2, outline: 12, scale: 3 },
      text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } },
    },
    "figtreeStudio",
    1.7,
  );
  const outlineReport = fixtures.report(preset, twoLineInput, thickOutline);
  assert.ok(
    outlineReport.issues.some((issue) => {
      return (
        issue.slotId === "batches.0.label" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(outlineReport.issues),
  );
  const roughBox = _patchSource({
    sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const roughReport = fixtures.report(preset, base, roughBox);
  assert.ok(
    roughReport.issues.some((issue) => {
      return (
        issue.slotId === "batches.0.label" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.box"
      );
    }),
    JSON.stringify(roughReport.issues),
  );
});

test("batch release caption clears second envelope top stroke and rough-shape borders", () => {
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  const twoBatchInput = {
    ...dense,
    intakeLabel: "Intake",
    destinationLabel: "Dest",
    boundaryLabel: "Edge",
    releaseLabel: "WWWWWWWWWWWWWWWWWW going g",
    batches: dense.batches.map((batch, index) => {
      return {
        ...batch,
        label: `B${index}`,
        items: batch.items.map((item, itemIndex) => {
          return { ...item, label: `I${itemIndex}` };
        }),
      };
    }),
  };
  const thickDefault = _patchSource(
    {
      stroke: { default: 8, scale: 3 },
      text: { graphic: { data: { letterSpacing: 0.35 } } },
    },
    "figtreeStudio",
    2.4,
  );
  const twoBatchReport = fixtures.report(preset, twoBatchInput, thickDefault);
  assert.ok(
    twoBatchReport.issues.some((issue) => {
      return (
        issue.slotId === "batches.0.releaseLabel" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(twoBatchReport.issues),
  );
  const singleBatchInput = {
    ...twoBatchInput,
    batches: [twoBatchInput.batches[0]],
  };
  const singleBatchReport = fixtures.report(
    preset,
    singleBatchInput,
    thickDefault,
  );
  assert.equal(
    singleBatchReport.issues.some((issue) => {
      return issue.slotId === "batches.0.releaseLabel";
    }),
    false,
    JSON.stringify(singleBatchReport.issues),
  );
  const roughShape = _patchSource({
    sketch: { shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const roughReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    roughShape,
  );
  ["boundaryLabel", "batches.0.label", "batches.0.releaseLabel"].forEach(
    (slotId) => {
      assert.ok(
        roughReport.issues.some((issue) => {
          return (
            issue.slotId === slotId &&
            issue.reason === "unsupported-geometry" &&
            issue.field === "sketch.shape"
          );
        }),
        `${slotId}:${JSON.stringify(roughReport.issues)}`,
      );
    },
  );
});

test("batch release boundary label clears thick envelope seal stroke and member boxes use elliptical corners", () => {
  const base = stockContracts[preset].defaultInput;
  const thickSeal = _patchSource(
    {
      stroke: { default: 12, scale: 3 },
      text: { graphic: { data: { letterSpacing: 0.35 } } },
    },
    "figtreeStudio",
    1.8,
  );
  const tallBoundary = { ...base, boundaryLabel: "WWWWWWWWWWWWWWWWWWWW" };
  const boundaryReport = fixtures.report(preset, tallBoundary, thickSeal);
  assert.ok(
    boundaryReport.issues.some((issue) => {
      return (
        issue.slotId === "boundaryLabel" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(boundaryReport.issues),
  );
  const ellipticalCorner = _patchSource({ corner: { cell: 45, scale: 1 } });
  const wideMember = {
    ...base,
    batches: [
      {
        ...base.batches[0],
        items: [
          { id: "a", label: "WWWWWW" },
          { id: "b", label: "B" },
        ],
      },
    ],
  };
  const cornerReport = fixtures.report(preset, wideMember, ellipticalCorner);
  assert.ok(
    cornerReport.issues.some((issue) => {
      return (
        issue.slotId === "batches.0.items.0.label" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(cornerReport.issues),
  );
});

test("batch release member rounded corner retains full inset at vertical stroke rounding boundary", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    intakeLabel: "In",
    destinationLabel: "Out",
    boundaryLabel: "Go",
    releaseLabel: "Done",
    batches: [
      {
        id: "batch-a",
        label: "A",
        items: [
          { id: "a", label: "WWWW WWW WWW" },
          { id: "b", label: "" },
        ],
      },
    ],
  };
  const source = (outline: number) => {
    return _patchSource(
      {
        corner: { cell: 45, scale: 1 },
        stroke: { outline, scale: 1.95 },
        text: {
          graphic: { data: { stroke: 0.1, letterSpacing: 0.35 } },
        },
      },
      "figtreeStudio",
      1.4,
    );
  };
  const boundaryReport = fixtures.report(preset, input, source(6.5));
  assert.equal(boundaryReport.ok, false);
  // Clamping distance to radiusY collapses the 100px interior
  // (2 * (45 + 6.3375) > 100), so availableBounds rejects the slot.
  assert.deepEqual(
    boundaryReport.issues.map((issue) => {
      return [issue.slotId, issue.field, issue.reason];
    }),
    [["batches.0.items.0.label", "availableBounds", "invalid-input"]],
  );
  const thinnerReport = fixtures.report(preset, input, source(6.4));
  assert.equal(thinnerReport.ok, false);
  assert.deepEqual(
    thinnerReport.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["batches.0.items.0.label", "word-overflow"]],
  );
});

test("batch release preserves Classic admission with rough geometry and large edits", () => {
  const input = stockContracts[preset].defaultInput;
  const classicRough = _patchSource(
    {
      sketch: {
        box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
        shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
      },
      stroke: { default: 12, outline: 12, scale: 3 },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicRough).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicRough, 150);
  });
});

type EasingIssue = {
  slotId: string;
  reason: string;
  field?: string;
};

function _assertUnsupportedEasingIssue(
  issues: ReadonlyArray<Readonly<EasingIssue>>,
  slotId: string,
  field: string,
): void {
  assert.ok(
    issues.some((issue) => {
      return (
        issue.slotId === slotId &&
        issue.reason === "unsupported-geometry" &&
        issue.field === field
      );
    }),
    `${slotId}:${JSON.stringify(issues)}`,
  );
}

test("batch release rejects overshooting or undershooting travel easing while Classic stays admitted", () => {
  const input = stockContracts[preset].defaultInput;
  const overshoot = _patchSource({
    motion: { travel: { easing: [0.34, 1.56, 0.64, 1] } },
  });
  const overshootReport = fixtures.report(preset, input, overshoot);
  assert.equal(overshootReport.ok, false);
  [
    "batches.0.label",
    "batches.0.releaseLabel",
    "batches.0.items.0.label",
  ].forEach((slotId) => {
    _assertUnsupportedEasingIssue(
      overshootReport.issues,
      slotId,
      "motion.travel.easing",
    );
  });
  const profileOvershoot = _patchSource({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.34, -0.4, 0.64, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, profileOvershoot);
  assert.equal(profileReport.ok, false);
  _assertUnsupportedEasingIssue(
    profileReport.issues,
    "batches.0.label",
    "motion.easingProfiles.snappy",
  );
  const classicOvershoot = _patchSource(
    { motion: { travel: { easing: [0.34, 1.56, 0.64, 1] } } },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicOvershoot).ok, true);
});
