/*
 * The spatial and the dissolve study while their beats overlap, on quarter
 * frames and under themes at the edges of what they may set. Then the same
 * frames in one mounted tree, sought in any order like a player does.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import dissolveStudy from "../../../../storyboards/explainers/study-graphic-match.json";
import spatialStudy from "../../../../storyboards/explainers/study-spatial-continuation.json";
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { mountInDom } from "../../../stock/presets/DecisionFork/__tests__/mountInDom";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { StudyScene } from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { getBodyBounds, getStagePaint, makeSceneElement, makeStudyScene } =
  await import("./bodyTransitionStudies.fixtures");
const { drawHandoff } = await import("./drawnHandoff.fixtures");

type StudyTheme = Pick<
  Parameters<typeof makeStudyScene>[0],
  "patches" | "themeId"
>;
/** The strongest two sets of words may be at once without being readable. */
const LEAST_READABLE = 0.02;

/** Classic with some of its semantic video tokens changed. */
function _makeClassicPatch(
  semantic: Readonly<Record<string, unknown>>,
): StudyTheme {
  return { themeId: "classic", patches: [{ other: { video: { semantic } } }] };
}

/** Curves that back off, turn round on the way, or swing past their end. */
const CURVES = {
  anticipating: [0.25, -1, 0.75, 2],
  reversing: [0.25, 2, 0.75, -1],
  overshooting: [0.34, 1.56, 0.64, 1],
};
const GRAPHIC_ROLES = ["heading", "label", "detail", "caption", "data"];
/** The edges a handoff can feel: its curves, its pace, its words. */
const HANDOFF_THEMES: ReadonlyArray<StudyTheme & { name: string }> = [
  ...["avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...Object.entries(CURVES).flatMap(([curve, easing]) => {
    return ["travel", "reveal", "depart"].map((step) => {
      const motion = { [step]: { easing } };
      return { name: `${curve} ${step}`, ..._makeClassicPatch({ motion }) };
    });
  }),
  ...[0.8, 1.5].map((tempo) => {
    const theme = _makeClassicPatch({ motion: { tempo } });
    return { name: `tempo ${tempo}`, ...theme };
  }),
  ...STOCK_THEME_EXTREMES.filter(({ name }) => {
    return name.endsWith("stagger");
  }),
];
/** The edges that make a diagram's words wider or higher. */
const WORD_THEMES: ReadonlyArray<StudyTheme & { name: string }> = [
  ...[0.125, 0.24, 0.4].map((letterSpacing) => {
    const graphic = Object.fromEntries(
      GRAPHIC_ROLES.map((role) => {
        return [role, { letterSpacing }];
      }),
    );
    const theme = _makeClassicPatch({ text: { graphic } });
    return { name: `letters ${letterSpacing}em apart`, ...theme };
  }),
  ...makeStockTextExtremes({
    fontSizeSteps: ["sm", "md", "lg", "28"],
    textRoles: ["label", "heading"],
  }),
];

/** The quarter frames of a study's overlap, its first and last included. */
function _listOverlap({ start, overlap }: StudyScene): number[] {
  return listFrames({ from: start * 4, until: (start + overlap) * 4 }).map(
    (quarter) => {
      return quarter / 4;
    },
  );
}

HANDOFF_THEMES.forEach(({ name, themeId, patches }) => {
  test(`the spatial study's bodies move on edge to edge, ${name}`, () => {
    const scene = makeStudyScene({ study: spatialStudy, themeId, patches });
    _listOverlap(scene).reduce((before, frame) => {
      const { beats, titles, token } = drawHandoff({ scene, frame });
      const [outgoing, incoming] = beats;
      assert.ok(outgoing && incoming, `f${frame}: a body is missing`);
      const gap = incoming.shift - outgoing.shift - 1600;
      assert.ok(Math.abs(gap) < 0.01, `f${frame}: a gap of ${gap}`);
      assert.ok(incoming.shift <= before, `f${frame}: turns back`);
      const visible = titles.filter(({ opacity }) => {
        return opacity > 0;
      });
      assert.ok(visible.length <= 1, `f${frame}: ${visible.length} titles`);
      assert.equal(token, undefined, `f${frame}: the question is still there`);
      return incoming.shift;
    }, 1600);
    const landed = drawHandoff({ scene, frame: scene.start + scene.overlap });
    const { shift, blur } = landed.beats[1]!;
    assert.deepEqual({ shift, blur }, { shift: 0, blur: 0 });
  });

  test(`the dissolve study's words change one set at a time, ${name}`, () => {
    const scene = makeStudyScene({ study: dissolveStudy, themeId, patches });
    _listOverlap(scene).reduce((before, frame) => {
      const { beats, titles } = drawHandoff({ scene, frame });
      const [outgoing, incoming] = beats;
      assert.ok(outgoing && incoming, `f${frame}: a picture is missing`);
      const words = [
        outgoing.ink * (1 - incoming.opacity),
        incoming.ink * incoming.opacity,
      ];
      assert.ok(Math.min(...words) < LEAST_READABLE, `f${frame}: ${words}`);
      assert.ok(incoming.opacity >= before, `f${frame}: fades back`);
      assert.equal(titles.length, 1, `f${frame}`);
      assert.equal(titles[0].opacity, 1, `f${frame}`);
      return incoming.opacity;
    }, 0);
    const landed = drawHandoff({ scene, frame: scene.start + scene.overlap });
    const { opacity, ink } = landed.beats[1]!;
    assert.deepEqual({ opacity, ink }, { opacity: 1, ink: 1 });
  });
});

WORD_THEMES.forEach(({ name, themeId, patches }) => {
  test(`the spatial study cuts none of its words, ${name}`, () => {
    const scene = makeStudyScene({ study: spatialStudy, themeId, patches });
    const { left, top, right, bottom } = getBodyBounds(scene);
    [0, 1].forEach((beatIndex) => {
      [12, 60, 90, 130, 180, 214].forEach((beatFrame) => {
        const paint = getStagePaint({ scene, beatIndex, beatFrame });
        assert.ok(paint.labels.length > 0);
        paint.labels.forEach((word) => {
          const isWhole =
            word.left >= left &&
            word.right <= right &&
            word.top >= top &&
            word.bottom <= bottom;
          const where = `beat ${beatIndex} f${beatFrame}`;
          assert.ok(isWhole, `${where}: ${word.label} is cut`);
        });
      });
    });
  });
});

[spatialStudy, dissolveStudy].forEach((study) => {
  test(`${study.id} draws a frame the same in any order`, async (context) => {
    const scene = makeStudyScene({ study });
    const { draw, drawFresh } = mountInDom(context);
    const forward = [
      0, 12, 60, 180, 194, 208, 215, 216, 217, 224, 229, 230.5, 231, 236, 239,
      240, 241, 300, 368, 455,
    ];
    const shuffled = [231, 60, 455, 217, 240, 0, 224, 300, 216, 239, 12, 208];
    const fresh = new Map<number, string>();
    for (const frame of forward) {
      // Drawn one after another, because all share one current frame.
      // oxlint-disable-next-line no-await-in-loop
      fresh.set(frame, await drawFresh(makeSceneElement({ scene, frame })));
    }
    for (const frame of [...forward, ...[...forward].reverse(), ...shuffled]) {
      // oxlint-disable-next-line no-await-in-loop
      const drawn = await draw(makeSceneElement({ scene, frame }));
      assert.equal(drawn, fresh.get(frame), `f${frame}`);
    }
  });
});
