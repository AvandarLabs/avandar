/*
 * The record study at the edges of what a theme may set: the interface's words
 * and the walk's never meet, the walk ends inside the film, and the tag stays
 * clear of it. Then the same frames in one mounted tree, sought in any order.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { mountInDom } from "../../../stock/presets/DecisionFork/__tests__/mountInDom";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { getBodyBounds, getStagePaint, isWithin, makeSceneElement } =
  await import("./bodyTransitionStudies.fixtures");
const { drawHandoff } = await import("./drawnHandoff.fixtures");
const {
  getClearSpace,
  getWalkInput,
  listRecordTags,
  listWalkBounds,
  makeRecordScene,
  readRecordWalk,
} = await import("./recordStudy.fixtures");

/** Words fainter than this cannot be read. */
const LEAST_READABLE = 0.02;
const LAST_FRAME = 449;

function _makeClassicPatch(
  semantic: Readonly<Record<string, unknown>>,
): VideoThemePatch {
  return { other: { video: { semantic } } };
}

/** Curves that back off, or swing past their end, on each step words use. */
const CURVES = Object.entries({
  anticipating: [0.25, -1, 0.75, 2],
  overshooting: [0.34, 1.56, 0.64, 1],
}).flatMap(([curve, easing]) => {
  return ["reveal", "depart", "travel"].map((step) => {
    const patch = _makeClassicPatch({ motion: { [step]: { easing } } });
    return { name: `${curve}-${step}`, themeId: "classic", patches: [patch] };
  });
});
const WIDE_LETTERS = [0.125, 0.24, 0.4].map((letterSpacing) => {
  const graphic = Object.fromEntries(
    ["heading", "label", "detail", "caption", "data"].map((role) => {
      return [role, { letterSpacing }];
    }),
  );
  return {
    name: `letters-${letterSpacing}em-apart`,
    themeId: "classic",
    patches: [_makeClassicPatch({ text: { graphic } })],
  };
});

[...STOCK_THEME_EXTREMES, ...CURVES].forEach(({ name, themeId, patches }) => {
  test(`the walk follows the interface and ends in time, ${name}`, () => {
    const scene = makeRecordScene({ themeId, patches });
    const { start, overlap } = scene;
    listFrames({ from: start * 2, until: (start + overlap) * 2 })
      .map((half) => {
        return half / 2;
      })
      .forEach((frame) => {
        const [outgoing, incoming] = drawHandoff({ scene, frame }).beats;
        assert.ok(outgoing && incoming, `f${frame}: a picture is missing`);
        const words = [
          outgoing.ink * (1 - incoming.opacity),
          incoming.ink * incoming.opacity,
        ];
        assert.ok(Math.min(...words) < LEAST_READABLE, `f${frame}: ${words}`);
      });
    const reached = listFrames({ from: 0, until: 224 }).map((beatFrame) => {
      const { visited, summary } = readRecordWalk({ scene, beatFrame });
      const count = visited.filter(Boolean).length;
      assert.equal(summary !== undefined, count === 6, `beat f${beatFrame}`);
      return count;
    });
    reached.reduce((before, count, beatFrame) => {
      const isNextStep = count === before || count === before + 1;
      assert.ok(isNextStep, `beat f${beatFrame}: ${count} after ${before}`);
      return count;
    }, 1);
    assert.ok(reached.indexOf(6) <= 224 - 12, "the end is held too briefly");
    const tags = listRecordTags({ scene, frame: LAST_FRAME });
    assert.deepEqual(
      tags.map(({ opacity }) => {
        return opacity;
      }),
      [1],
    );
  });
});

[
  ...WIDE_LETTERS,
  ...makeStockTextExtremes({
    fontSizeSteps: ["sm", "md", "lg", "28"],
    textRoles: ["label", "data"],
  }),
].forEach(({ name, themeId, patches }) => {
  test(`the nodes' words stay in the picture and off the tag, ${name}`, () => {
    const scene = makeRecordScene({ themeId, patches });
    const [tag] = listRecordTags({ scene, frame: LAST_FRAME });
    const outer = getBodyBounds(scene);
    const words = getWalkInput(scene).nodes.flatMap(({ label, detail }) => {
      return [label, detail];
    });
    [24, 100, LAST_FRAME - scene.start].forEach((beatFrame) => {
      const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
      const drawn = labels.filter(({ label }) => {
        return words.includes(label);
      });
      assert.equal(drawn.length, words.length);
      drawn.forEach((inner) => {
        const where = `beat f${beatFrame}: ${JSON.stringify(inner)}`;
        assert.ok(isWithin({ inner, outer }), where);
      });
      listWalkBounds({ scene, beatFrame }).forEach((second) => {
        const space = getClearSpace({ first: tag, second });
        assert.ok(space > 0, `beat f${beatFrame}: ${JSON.stringify(second)}`);
      });
    });
  });
});

test("the film draws a frame the same in any order", async (context) => {
  const scene = makeRecordScene();
  const { draw, drawFresh } = mountInDom(context);
  const forward = [0, 92, 200, 209, 226, 238, 244, 246.5, 250, 264, 371, 449];
  const shuffled = [250, 0, 449, 226, 371, 209, 244, 92, 264, 200, 238, 246.5];
  const fresh = new Map<number, string>();
  for (const frame of forward) {
    // Drawn one after another, because all share one current frame.
    fresh.set(frame, await drawFresh(makeSceneElement({ scene, frame })));
  }
  for (const frame of [...forward, ...[...forward].reverse(), ...shuffled]) {
    const drawn = await draw(makeSceneElement({ scene, frame }));
    assert.equal(drawn, fresh.get(frame), `f${frame}`);
  }
});
