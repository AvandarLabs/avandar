/**
 * Verifies themed caption reservation, Node validator and renderer lockstep,
 * structural-vs-themed parsing, and plan-scoped safe scene height.
 */
import "../../../../scripts/yaml/registerYaml";
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";

const {
  parseStoryboard,
  safeParseStoryboard,
  storyboardSchema,
  storyboardStructureSchema,
} = await import("../../../storyboard/schema/schema");
const { StoryFilmPicture } =
  await import("../../../storyboard/StoryFilm/StoryFilmPicture");
const { StoryFilmShared } =
  await import("../../../storyboard/StoryFilm/StoryFilmShared/StoryFilmShared");
const { validateAvandarShot } =
  await import("../../../storyboard/schema/storyboardSchema/validateStoryboard/validateAvandarShot");
const { CaptionOverlay } = await import("../../CaptionOverlay");
const { CaptionLayout } = await import("../CaptionLayout");
const {
  AVANDAR_SHOT,
  LONG_CUE,
  NARROW_FIT_CUE,
  loadContinuityStoryboardFixture,
  makeStageThemeSource,
  makeStoryboardPlanFixture,
  makeThemeFromSource,
  renderThemedElement,
} = await import("./themedStageTestHelpers");

const INTER_LOCKSTEP_SOURCE = makeStageThemeSource({
  fontId: "inter",
  letterSpacing: 0.06,
  captionSize: 40,
  strokeScale: 3,
});
const WIDE_INTER_THEME = makeThemeFromSource(
  makeStageThemeSource({
    fontId: "inter",
    letterSpacing: 0.1,
    captionSize: 44,
  }),
);
const AVANDAR_LONG_CUES = [
  { id: "c1", shotId: "prod", startFrame: 0, endFrame: 30, text: "Short." },
  { id: "c2", shotId: "prod", startFrame: 30, endFrame: 90, text: LONG_CUE },
];

test("captionBand reserves zero for empty cues and 160 for short cues", () => {
  const theme = makeThemeFromSource(makeStageThemeSource());
  assert.equal(
    CaptionLayout.captionBand({ cues: [], width: 1600, height: 1000, theme }),
    0,
  );
  assert.equal(
    CaptionLayout.captionBand({
      cues: [{ text: "Short." }],
      width: 1600,
      height: 1000,
      theme,
    }),
    160,
  );
});

test("captionBand equals max(160, tallest cue) across order and theme overrides", () => {
  const theme = makeThemeFromSource(
    makeStageThemeSource({
      fontId: "inter",
      letterSpacing: 0.08,
      captionSize: 42,
      strokeScale: 4,
    }),
  );
  const cues = [{ text: "Short." }, { text: LONG_CUE }];
  const longGeometry = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: 1600,
    height: 1000,
    theme,
    bottom: 72,
  });
  const band = CaptionLayout.captionBand({
    cues,
    width: 1600,
    height: 1000,
    theme,
    bottom: 72,
  });
  assert.ok(band > 160);
  assert.equal(band, Math.max(160, longGeometry.requiredBand));
  assert.equal(
    band,
    CaptionLayout.captionBand({
      cues: [...cues].reverse(),
      width: 1600,
      height: 1000,
      theme,
      bottom: 72,
    }),
  );
});

test("CaptionOverlay renders exact themed box height, border, and wrapped lines", () => {
  const theme = makeThemeFromSource(INTER_LOCKSTEP_SOURCE);
  const plan = parseStoryboard({
    input: makeStoryboardPlanFixture(),
    theme,
    captionOptions: { bottom: 64 },
  });
  const expected = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: plan.width,
    height: plan.height,
    theme,
    bottom: 64,
  });
  const markup = renderThemedElement({
    source: INTER_LOCKSTEP_SOURCE,
    children: createElement(CaptionOverlay, {
      frame: 45,
      cues: plan.narration,
      width: plan.width,
      height: plan.height,
      bottom: 64,
    }),
  });
  assert.ok(markup.includes(`height:${expected.boxHeight}px`));
  assert.ok(markup.includes("bottom:64px"));
  assert.ok(markup.includes(`border:${expected.borderWidth}px solid`));
  assert.ok(markup.includes("font-kerning:none"));
  expected.lines.forEach((line) => {
    assert.ok(markup.includes(`<div>${line}</div>`));
  });
});

test("Node validator, StoryFilmShared, and StoryFilmPicture share safe and box heights", () => {
  const theme = makeThemeFromSource(INTER_LOCKSTEP_SOURCE);
  const captionOptions = { bottom: 64 };
  const plan = parseStoryboard({
    input: makeStoryboardPlanFixture(),
    theme,
    captionOptions,
  });
  const band = CaptionLayout.captionBand({
    cues: plan.narration,
    width: plan.width,
    height: plan.height,
    theme,
    ...captionOptions,
  });
  const expected = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: plan.width,
    height: plan.height,
    theme,
    ...captionOptions,
  });
  const sceneHeight = StoryFilmShared.getSceneHeight(plan, {
    theme,
    ...captionOptions,
  });
  assert.equal(sceneHeight, plan.height - band);
  const filmMarkup = renderThemedElement({
    source: INTER_LOCKSTEP_SOURCE,
    children: createElement(StoryFilmPicture, {
      plan,
      frame: 45,
      captionOptions,
    }),
  });
  assert.ok(filmMarkup.includes(`height:${sceneHeight}px`));
  assert.ok(filmMarkup.includes(`height:${expected.boxHeight}px`));
});

test("avandar shots reject over-tall themed caption bands", () => {
  assert.throws(() => {
    return parseStoryboard({
      input: makeStoryboardPlanFixture({
        shots: [AVANDAR_SHOT],
        narration: AVANDAR_LONG_CUES,
      }),
      theme: WIDE_INTER_THEME,
    });
  }, /1600 × 840 stage/);
});

test("captions-off avandar films retain full canvas height", () => {
  const parsedOff = parseStoryboard({
    input: makeStoryboardPlanFixture({
      height: 840,
      delivery: { width: 1600, height: 840 },
      captions: false,
      shots: [AVANDAR_SHOT],
      narration: AVANDAR_LONG_CUES,
    }),
    theme: WIDE_INTER_THEME,
  });
  assert.equal(
    StoryFilmShared.getSceneHeight(parsedOff, { theme: WIDE_INTER_THEME }),
    840,
  );
});

test("structural parsing defers geometry so narrow themed fonts pass", () => {
  const figtreeTheme = makeThemeFromSource(makeStageThemeSource());
  const narrowPlan = makeStoryboardPlanFixture({
    shots: [AVANDAR_SHOT],
    narration: [
      {
        id: "c1",
        shotId: "prod",
        startFrame: 0,
        endFrame: 60,
        text: NARROW_FIT_CUE,
      },
    ],
  });
  assert.equal(storyboardStructureSchema.safeParse(narrowPlan).success, true);
  assert.equal(storyboardSchema.safeParse(narrowPlan).success, false);
  assert.equal(
    safeParseStoryboard({ input: narrowPlan, theme: figtreeTheme }).success,
    true,
  );
});

test("continuity shots reject over-tall themed caption bands and keep 840px stage height for short cues", () => {
  const { rawPlan, cueBase } = loadContinuityStoryboardFixture();
  assert.throws(() => {
    return parseStoryboard({
      input: {
        ...rawPlan,
        captions: true,
        narration: [{ ...cueBase, text: LONG_CUE }],
      },
      theme: WIDE_INTER_THEME,
    });
  }, /1600 by 840 stage/);
  const parsedContinuity = parseStoryboard({
    input: {
      ...rawPlan,
      captions: true,
      narration: [{ ...cueBase, text: "Short." }],
    },
    theme: WIDE_INTER_THEME,
  });
  assert.equal(
    StoryFilmShared.getSceneHeight(parsedContinuity, {
      theme: WIDE_INTER_THEME,
    }),
    840,
  );
});

test("validateAvandarShot accepts a shot when plan-scoped sceneHeight fits despite a wider shot theme", () => {
  const planTheme = makeThemeFromSource(makeStageThemeSource());
  const plan = parseStoryboard({
    input: makeStoryboardPlanFixture({
      shots: [{ ...AVANDAR_SHOT, theme: { background: "#ffffff" } }],
      narration: [
        {
          id: "c1",
          shotId: "prod",
          startFrame: 0,
          endFrame: 60,
          text: NARROW_FIT_CUE,
        },
      ],
    }),
    theme: planTheme,
  });
  const firstShot = plan.shots[0];
  if (!firstShot || firstShot.scene !== "avandar") {
    assert.fail("Expected first shot to be an avandar shot");
  }
  const issues: string[] = [];
  validateAvandarShot({
    plan,
    shot: firstShot,
    issue: (message) => {
      issues.push(message);
    },
    theme: WIDE_INTER_THEME,
    sceneHeight: 840,
  });
  assert.deepEqual(issues, []);
});
