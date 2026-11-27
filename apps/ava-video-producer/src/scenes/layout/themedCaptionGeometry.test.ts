/**
 * Verifies theme-aware caption geometry, storyboard safe-area lockstep,
 * counter range sizing, pill baseline alignment, and Classic parity.
 */
import "../../../scripts/yaml/registerYaml";
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";

const {
  parseStoryboard,
  safeParseStoryboard,
  storyboardSchema,
  storyboardStructureSchema,
} = await import("../../storyboard/schema/schema");
const { StoryFilmPicture } =
  await import("../../storyboard/StoryFilm/StoryFilmPicture");
const { StoryFilmShared } =
  await import("../../storyboard/StoryFilm/StoryFilmShared/StoryFilmShared");
const { makeResolvedVideoThemeFromSource } =
  await import("../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource");
const { DEFAULT_VIDEO_THEME_SOURCE } =
  await import("../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments");
const { VideoThemeProvider } =
  await import("../../videoTheme/VideoThemeProvider/VideoThemeProvider");
const { CaptionOverlay } = await import("../CaptionOverlay");
const { GraphEdgeLabel } =
  await import("../GraphScene/GraphEdgeView/GraphEdgeLabel/GraphEdgeLabel");
const { StageTheme } = await import("../StageTheme/StageTheme");
const { CaptionLayout } = await import("./CaptionLayout");
const { GraphLayout } = await import("./GraphLayout");
const { TextLayout } = await import("./TextLayout");

const LONG_CUE =
  "A deliberately long narration sentence spanning multiple wrapped lines so tracking, border scaling, and font metrics push the reserved caption band above the minimum floor.";
const NARROW_FIT_CUE =
  "Filter little items Filter little items Filter little items Filter litt";
const AVANDAR_SHOT = {
  id: "prod",
  scene: "avandar",
  durationInFrames: 90,
  transitionInFrames: 0,
  props: { feature: "explorer", fromFrame: 0, mode: "full" },
};

function _identity(value: number): number {
  return value;
}

function _makeSource(
  opts: Readonly<{
    fontId?: "figtreeStudio" | "inter";
    letterSpacing?: number;
    captionSize?: number;
    strokeScale?: number;
    figures?: "normal" | "tabular-nums";
  }> = {},
): VideoThemeSource {
  const family = opts.fontId ?? "figtreeStudio";
  const caption = {
    family,
    ...(opts.captionSize === undefined ? {} : { size: opts.captionSize }),
    ...(opts.letterSpacing === undefined
      ? {}
      : { letterSpacing: opts.letterSpacing }),
  };
  const figure = {
    family,
    ...(opts.figures === undefined ? {} : { fontVariantNumeric: opts.figures }),
  };
  const role = { family };
  const patch: VideoThemePatch = {
    other: {
      video: {
        semantic: {
          ...(opts.strokeScale === undefined
            ? {}
            : { stroke: { scale: opts.strokeScale } }),
          text: {
            stage: {
              caption,
              sceneHeading: role,
              sceneBody: role,
              cardTitle: role,
              figure,
              heroFigure: role,
              windowHeadline: role,
              barLabel: role,
              wordmark: role,
            },
          },
        },
      },
    },
  };
  return {
    ...DEFAULT_VIDEO_THEME_SOURCE,
    scope: { overrideIds: [], patches: [patch] },
  };
}

function _resolve(source: VideoThemeSource): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(source);
}

function _makePlan(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    version: 1,
    id: "themed-caption-check",
    title: "Themed caption check",
    description: "Exercises themed caption band and safe-area lockstep.",
    sourceNotes: ["Synthetic test fixture"],
    purpose: "standalone",
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1600, height: 1000 },
    shots: [
      {
        id: "shot-1",
        scene: "typography",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: { lines: ["Hello world"] },
      },
    ],
    narration: [
      {
        id: "c1",
        shotId: "shot-1",
        startFrame: 0,
        endFrame: 30,
        text: "Short.",
      },
      {
        id: "c2",
        shotId: "shot-1",
        startFrame: 30,
        endFrame: 90,
        text: LONG_CUE,
      },
    ],
    captions: true,
    ...overrides,
  };
}

test("captionBand reserves 0 for empty cues and max(160, all cues) across theme overrides", () => {
  const theme = _resolve(
    _makeSource({
      fontId: "inter",
      letterSpacing: 0.08,
      captionSize: 42,
      strokeScale: 4,
    }),
  );
  const cues = [{ text: "Short." }, { text: LONG_CUE }];
  assert.equal(
    CaptionLayout.captionBand({ cues: [], width: 1600, height: 1000, theme }),
    0,
  );
  assert.equal(
    CaptionLayout.captionBand({
      cues: [{ text: "Short." }],
      width: 1600,
      height: 1000,
      theme: _resolve(_makeSource()),
    }),
    160,
  );
  const long = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: 1600,
    height: 1000,
    role: theme.semantic.text.stage.caption,
    fontSize: 42,
    bottom: 72,
    borderWidth: 4,
  });
  const band = CaptionLayout.captionBand({
    cues,
    width: 1600,
    height: 1000,
    theme,
    bottom: 72,
  });
  assert.ok(band > 160);
  assert.equal(band, Math.max(160, long.requiredBand));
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

test("Node validator, StoryFilm safe area, and CaptionOverlay agree on band, box height, and lines", () => {
  const source = _makeSource({
    fontId: "inter",
    letterSpacing: 0.06,
    captionSize: 40,
    strokeScale: 3,
  });
  const theme = _resolve(source);
  const captionOptions = { bottom: 64 };
  const plan = parseStoryboard({ input: _makePlan(), theme, captionOptions });
  const expectedBand = CaptionLayout.captionBand({
    cues: plan.narration,
    width: plan.width,
    height: plan.height,
    theme,
    ...captionOptions,
  });
  const sceneHeight = StoryFilmShared.getSceneHeight(plan, {
    theme,
    ...captionOptions,
  });
  assert.equal(sceneHeight, plan.height - expectedBand);
  const expected = CaptionLayout.captionGeometry({
    text: LONG_CUE,
    width: plan.width,
    height: plan.height,
    role: theme.semantic.text.stage.caption,
    fontSize: 40,
    bottom: 64,
    borderWidth: 3,
  });
  const overlayMarkup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      children: createElement(CaptionOverlay, {
        frame: 45,
        cues: [
          { id: "c1", startFrame: 0, endFrame: 30, text: "Short." },
          { id: "c2", startFrame: 30, endFrame: 90, text: LONG_CUE },
        ],
        width: plan.width,
        height: plan.height,
        bottom: 64,
      }),
    }),
  );
  assert.ok(overlayMarkup.includes(`height:${expected.boxHeight}px`));
  assert.ok(overlayMarkup.includes("bottom:64px"));
  assert.ok(overlayMarkup.includes(`border:${expected.borderWidth}px solid`));
  assert.ok(overlayMarkup.includes("font-kerning:none"));
  assert.ok(overlayMarkup.includes("font-variant-ligatures:none"));
  expected.lines.forEach((line) => {
    assert.ok(overlayMarkup.includes(`<div>${line}</div>`));
  });
  const filmMarkup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      children: createElement(StoryFilmPicture, {
        plan,
        frame: 45,
        captionOptions,
      }),
    }),
  );
  assert.ok(filmMarkup.includes(`height:${sceneHeight}px`));
  assert.ok(filmMarkup.includes(`height:${expected.boxHeight}px`));
});

test("avandar, continuity, captions-off, and structural-vs-themed split share themed band validation", () => {
  const wideTheme = _resolve(
    _makeSource({ fontId: "inter", letterSpacing: 0.1, captionSize: 44 }),
  );
  const figtreeTheme = _resolve(_makeSource({ fontId: "figtreeStudio" }));
  const avandarCues = [
    { id: "c1", shotId: "prod", startFrame: 0, endFrame: 30, text: "Short." },
    { id: "c2", shotId: "prod", startFrame: 30, endFrame: 90, text: LONG_CUE },
  ];
  assert.throws(() => {
    return parseStoryboard({
      input: _makePlan({ shots: [AVANDAR_SHOT], narration: avandarCues }),
      theme: wideTheme,
    });
  }, /1600 × 840 stage/);
  const narrowPlan = _makePlan({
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
  const parsedOff = parseStoryboard({
    input: _makePlan({
      height: 840,
      delivery: { width: 1600, height: 840 },
      captions: false,
      shots: [AVANDAR_SHOT],
      narration: avandarCues,
    }),
    theme: wideTheme,
  });
  assert.equal(
    StoryFilmShared.getSceneHeight(parsedOff, { theme: wideTheme }),
    840,
  );
  const contRaw = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../storyboards/explainers/study-shared-object-handoff.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const shot = contRaw.shots[0];
  const cueBase = {
    id: "c1",
    shotId: shot.id,
    beatId: shot.props.beats[0].id,
    startFrame: 0,
    endFrame: 30,
  };
  assert.throws(() => {
    return parseStoryboard({
      input: {
        ...contRaw,
        captions: true,
        narration: [{ ...cueBase, text: LONG_CUE }],
      },
      theme: wideTheme,
    });
  }, /1600 by 840 stage/);
  const parsedCont = parseStoryboard({
    input: {
      ...contRaw,
      captions: true,
      narration: [{ ...cueBase, text: "Short." }],
    },
    theme: wideTheme,
  });
  assert.equal(
    StoryFilmShared.getSceneHeight(parsedCont, { theme: wideTheme }),
    840,
  );
});

test("counter range sizing covers proportional intermediate digits wider than both endpoints", () => {
  const theme = _resolve(_makeSource({ fontId: "inter", figures: "normal" }));
  const role = theme.semantic.text.stage.figure;
  const envelope = TextLayout.getCounterRangeEnvelope({
    from: 1111,
    to: 1777,
    precision: 0,
    fontSize: 100,
    role,
  });
  const startWidth = TextLayout.measureTextWidth({
    text: "1,111",
    fontSize: 100,
    role,
  });
  const endWidth = TextLayout.measureTextWidth({
    text: "1,777",
    fontSize: 100,
    role,
  });
  const midWidth = TextLayout.measureTextWidth({
    text: "1,444",
    fontSize: 100,
    role,
  });
  assert.ok(envelope.width > Math.max(startWidth, endWidth));
  assert.ok(envelope.width >= midWidth);
  const signed = TextLayout.getCounterRangeEnvelope({
    from: -11.11,
    to: 17.77,
    precision: 2,
    fontSize: 80,
    role,
  });
  assert.ok(
    signed.width >=
      TextLayout.measureTextWidth({ text: "-10.44", fontSize: 80, role }),
  );
  const fitted = TextLayout.fitMetricContent({
    width: Math.ceil((endWidth + midWidth) / 2) + 162,
    height: 600,
    label: "Active count",
    from: 1111,
    value: 1777,
    unit: "ms",
    precision: 0,
    roles: {
      figure: role,
      label: theme.semantic.text.stage.caption,
      unit: theme.semantic.text.stage.sceneBody,
      detail: theme.semantic.text.stage.sceneBody,
    },
  });
  assert.ok(fitted.numberSize < 100);
});

test("cap-centered pills use capHeight/2 while descender-inclusive text uses ink-centered alignment", () => {
  const theme = _resolve(_makeSource({ fontId: "figtreeStudio" }));
  const role = theme.semantic.text.stage.sceneBody;
  const capRun = TextLayout.measureTextRun({ text: "API", fontSize: 20, role });
  const descRun = TextLayout.measureTextRun({
    text: "gyp",
    fontSize: 20,
    role,
  });
  assert.ok(capRun && descRun && descRun.inkBounds);
  assert.equal(
    TextLayout.getBaselineOffset({ run: capRun, mode: "cap-centered" }),
    capRun.capHeight / 2,
  );
  const inkOffset = TextLayout.getBaselineOffset({
    run: descRun,
    mode: "ink-centered",
  });
  assert.equal(
    inkOffset,
    -(descRun.inkBounds.yMin + descRun.inkBounds.yMax) / 2,
  );
  assert.ok(inkOffset < descRun.capHeight / 2);
  const pill = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(GraphEdgeLabel, {
        tokens: theme.semantic,
        scales: { stroke: _identity, corner: _identity, wash: _identity },
        scene: theme.semantic.color.scene,
        edge: { id: "e1", from: "a", to: "b", label: "API" },
        fontSizes: theme.mantine.fontSizes,
        start: { x: 0, y: 0 },
        end: { x: 200, y: 0 },
        labelWidth: 80,
      }),
    ),
  );
  assert.ok(pill.includes("Avandar Grove"));
  assert.ok(!pill.includes('dominant-baseline="central"'));
});

test("classic roles and theme-omitted callers preserve exact classic geometry and CSS markup", () => {
  const classicTheme = StageTheme.getClassicStageTheme();
  const classicCss = StageTheme.getStageTextStyle({
    role: classicTheme.semantic.text.stage.caption,
  });
  assert.equal(classicCss.fontKerning, undefined);
  assert.equal(classicCss.fontFeatureSettings, undefined);
  assert.equal(
    classicCss.fontFamily,
    classicTheme.semantic.text.stage.caption.fontFamily,
  );
  const curatedTheme = _resolve(_makeSource({ fontId: "figtreeStudio" }));
  const curatedCss = StageTheme.getStageTextStyle({
    role: curatedTheme.semantic.text.stage.caption,
  });
  assert.equal(curatedCss.fontFamily, "'Avandar Grove'");
  assert.equal(curatedCss.fontKerning, "none");
  assert.equal(curatedCss.fontVariantLigatures, "none");
  assert.equal(curatedCss.fontSynthesis, "none");
  assert.equal(curatedCss.fontOpticalSizing, "none");
  const plan = _makePlan({
    narration: [
      {
        id: "c1",
        shotId: "shot-1",
        startFrame: 0,
        endFrame: 60,
        text: "Classic check.",
      },
    ],
  });
  assert.equal(storyboardStructureSchema.safeParse(plan).success, true);
  assert.equal(storyboardSchema.safeParse(plan).success, true);
  const bounds = { x: 0, y: 0, width: 1200, height: 600 };
  const node = { id: "n", label: "Node", x: 0.5, y: 0.5 };
  assert.deepEqual(
    GraphLayout.graphNodeRect({ node, bounds }),
    GraphLayout.graphNodeRect({
      node,
      bounds,
      roles: { label: classicTheme.semantic.text.stage.cardTitle },
    }),
  );
});
