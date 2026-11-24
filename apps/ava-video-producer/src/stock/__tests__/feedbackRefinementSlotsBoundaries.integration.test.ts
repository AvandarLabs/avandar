/** Geometry, face-boundary, and clearance tests for Feedback Refinement. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { FeedbackRefinement } from "../presets/FeedbackRefinement/FeedbackRefinement";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "feedback-refinement";
const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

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

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("feedback refinement rejects missing glyphs in preflight and checked drawing while ignoring disabled round labels", () => {
  const base = stockContracts[preset].defaultInput;
  const hiddenInput = {
    ...base,
    showRoundLabels: false,
    rounds: [{ ...base.rounds[0], label: "界" }],
  };
  assert.equal(fixtures.report(preset, hiddenInput).ok, true);
  const badInput = { ...base, artifactLabel: "界" };
  assert.deepEqual(
    fixtures.report(preset, badInput).issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["artifactLabel", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, badInput);
  }, /artifactLabel/);
  [
    {},
    { ...base, extra: true },
    { ...base, rounds: [] },
    { ...base, rounds: [{ ...base.rounds[0], revised: base.rounds[0].draft }] },
    {
      ...base,
      rounds: [
        base.rounds[0],
        { ...base.rounds[0], draft: "Mismatch", revised: "Other" },
      ],
    },
  ].forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("feedback refinement same-input face boundary passes Mono and rejects Figtree in preflight and drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    roleLabels: { author: "W".repeat(16), reviewer: "Peer" },
  };
  const source = (font: string) => {
    return _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      font,
      2.3,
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
    [["roleLabels.author", "height-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(FeedbackRefinement, {
          id: "feedback-face-boundary",
          input,
          frame: 150,
          accent: "#72d5bd",
        }),
      }),
    );
  }, /roleLabels\.author/);
});

test("feedback refinement role labels clear artifact heading, bracket top, and rough shapes", () => {
  const base = stockContracts[preset].defaultInput;
  const tallArtifact = {
    ...base,
    artifactLabel: "W".repeat(24),
    roleLabels: { author: "W".repeat(16), reviewer: "Peer" },
  };
  const tallSource = _patchSource(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    2.2,
  );
  const headingReport = fixtures.report(preset, tallArtifact, tallSource);
  assert.ok(_hasIssue(headingReport, "artifactLabel", "height-overflow"));
  assert.ok(_hasIssue(headingReport, "roleLabels.author", "height-overflow"));
  const roughReport = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  ["roleLabels.author", "roleLabels.reviewer"].forEach((slotId) => {
    assert.ok(
      _hasIssue(roughReport, slotId, "unsupported-geometry", "sketch.shape"),
    );
  });
});

test("feedback refinement round label reserves bracket legs, draft box top, and rough geometry", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showRoundLabels: true,
  };
  const slot = fixtures.slots(preset, input).find((candidate) => {
    return candidate.slotId === "rounds.0.label";
  });
  assert.deepEqual(slot?.availableBounds, {
    x: -100,
    y: 188,
    width: 500,
    height: 31.5,
  });
  const boxReport = fixtures.report(
    preset,
    input,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      boxReport,
      "rounds.0.label",
      "unsupported-geometry",
      "sketch.box",
    ),
  );
  const shapeReport = fixtures.report(
    preset,
    input,
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      shapeReport,
      "rounds.0.label",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
});

test("feedback refinement draft and revised slots enforce clip bounds, rounded corners, and rough boxes", () => {
  const base = stockContracts[preset].defaultInput;
  const threeLineInput = {
    ...base,
    rounds: [
      {
        ...base.rounds[0],
        draft: "WWWWWWWW WWWWWWWW gggggggg",
        revised: "WWWWWWWW WWWWWWWW pppppppp",
      },
    ],
  };
  const clipReport = fixtures.report(
    preset,
    threeLineInput,
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      "figtreeStudio",
      1.8,
    ),
  );
  ["rounds.0.draft", "rounds.0.revised"].forEach((slotId) => {
    assert.ok(_hasIssue(clipReport, slotId, "height-overflow"));
  });
  const wideDraftInput = {
    ...base,
    rounds: [
      { ...base.rounds[0], draft: "W".repeat(26), revised: "V".repeat(26) },
    ],
  };
  const cornerReport = fixtures.report(
    preset,
    wideDraftInput,
    _patchSource({ corner: { cell: 48, scale: 3 } }),
  );
  ["rounds.0.draft", "rounds.0.revised"].forEach((slotId) => {
    assert.ok(_hasIssue(cornerReport, slotId, "word-overflow"));
  });
  const roughReport = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  ["rounds.0.draft", "rounds.0.revised"].forEach((slotId) => {
    assert.ok(
      _hasIssue(roughReport, slotId, "unsupported-geometry", "sketch.box"),
    );
  });
});

test("feedback refinement note box enforces 78px height, rounded corners, and rough boxes", () => {
  const base = stockContracts[preset].defaultInput;
  const threeLineNote = {
    ...base,
    rounds: [{ ...base.rounds[0], feedback: "WWWWWWWWWW WWWWWWWWWW gggggg" }],
  };
  const noteReport = fixtures.report(
    preset,
    threeLineNote,
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      "figtreeStudio",
      1.5,
    ),
  );
  assert.ok(_hasIssue(noteReport, "rounds.0.feedback", "height-overflow"));
  const getNoteBounds = (scale: number) => {
    return fixtures
      .slots(preset, base, _patchSource({ corner: { scale } }))
      .find((candidate) => {
        return candidate.slotId === "rounds.0.feedback";
      })!.availableBounds!;
  };
  const sharpNote = getNoteBounds(0);
  const roundedNote = getNoteBounds(3);
  assert.equal(sharpNote.x, 0.5);
  assert.equal(sharpNote.width, 319);
  assert.ok(roundedNote.x > sharpNote.x && roundedNote.width < sharpNote.width);
  const roughReport = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      roughReport,
      "rounds.0.feedback",
      "unsupported-geometry",
      "sketch.box",
    ),
  );
});

test("feedback refinement final caption reserves settled trail bounds only when overlapping a visible trail", () => {
  const base = stockContracts[preset].defaultInput;
  const getFinalBounds = (input: typeof base) => {
    return fixtures.slots(preset, input).find((candidate) => {
      return candidate.slotId === "finalLabel";
    })!.availableBounds;
  };
  const hasFinalIssue = (
    input: typeof base,
    source = _patchSource({ sketch: { box: roughProfile } }),
  ) => {
    return fixtures.report(preset, input, source).issues.some((issue) => {
      return issue.slotId === "finalLabel";
    });
  };
  assert.deepEqual(getFinalBounds({ ...base, showReviewTrail: true }), {
    x: 0,
    y: 330.5,
    width: 960,
    height: 169,
  });
  assert.deepEqual(getFinalBounds({ ...base, showReviewTrail: false }), {
    x: 0,
    y: 330.5,
    width: 960,
    height: 269.5,
  });
  assert.deepEqual(
    getFinalBounds({ ...base, finalLabel: "C", showReviewTrail: true }),
    { x: 0, y: 330.5, width: 960, height: 269.5 },
  );
  const roughBox = _patchSource({ sketch: { box: roughProfile } });
  assert.ok(
    _hasIssue(
      fixtures.report(preset, { ...base, showReviewTrail: true }, roughBox),
      "finalLabel",
      "unsupported-geometry",
      "sketch.box",
    ),
  );
  assert.equal(
    hasFinalIssue({ ...base, showReviewTrail: false }, roughBox),
    false,
  );
  assert.equal(
    hasFinalIssue(
      { ...base, finalLabel: "C", showReviewTrail: true },
      roughBox,
    ),
    false,
  );
});

test("feedback refinement preserves Classic admission with rough geometry and large scales", () => {
  const input = stockContracts[preset].defaultInput;
  const classicRough = _patchSource(
    {
      sketch: { box: roughProfile, shape: roughProfile },
      corner: { cell: 48, scale: 3 },
      stroke: { default: 12, outline: 12, scale: 3 },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicRough).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicRough, 150);
  });
});
