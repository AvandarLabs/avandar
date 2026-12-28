import assert from "node:assert/strict";
import test from "node:test";
import { STOCK_THEME_EXTREMES } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { sourceMergeDefaultInput } from "../../../presets/SourceMerge/SourceMerge.fixtures";
import { getPaintLayersFromMarkup, type PaintLayer } from "./paintLayers";
import { BUILT_IN_EXTREMES, renderSourceMerge } from "./sourceMergeMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";

/** The frame the first source card starts to fade in after. */
const CARD_CUE = 12;
/** The frame the hub starts to fade in after. */
const HUB_CUE = 24;
/** The frame each source's line starts to draw after. */
const LINE_CUES = [24, 27, 30];
/** Right of every card in any outline, and left of where the lines end. */
const CARDS_END = 400;

type Scene = { extreme: StockThemeExtreme; count: number };

/** Every built-in theme, the thickest and wildest lines, and every count. */
const SCENES: ReadonlyArray<Readonly<Scene>> = [
  ...BUILT_IN_EXTREMES.map((extreme) => {
    return { extreme, count: 3 };
  }),
  ...STOCK_THEME_EXTREMES.filter(({ name }) => {
    return name === "heavy-lines" || name === "wildest-lines";
  }).map((extreme) => {
    return { extreme, count: 3 };
  }),
  ...[1, 2].map((count) => {
    return { extreme: BUILT_IN_EXTREMES[0], count };
  }),
];

/** Every shape that puts paint on the ground, which is the first shape. */
function _getPainted({
  scene,
  frame,
}: Readonly<{ scene: Scene; frame: number }>): PaintLayer[] {
  const input = {
    ...sourceMergeDefaultInput,
    sources: sourceMergeDefaultInput.sources.slice(0, scene.count),
  };
  const [, ...shapes] = getPaintLayersFromMarkup(
    renderSourceMerge({ frame, extreme: scene.extreme, input }),
  );
  return shapes.filter(({ fill, stroke }) => {
    return fill !== undefined || stroke !== undefined;
  });
}

function _getRight(layer: Readonly<PaintLayer>): number {
  return Math.max(
    ...layer.outlines.flatMap(({ points }) => {
      return points.map(({ x }) => {
        return x;
      });
    }),
  );
}

function _getSceneName({ extreme, count }: Readonly<Scene>): string {
  return `${extreme.name}, ${count} sources`;
}

test("nothing is painted before the first card enters", () => {
  SCENES.forEach((scene) => {
    [0, 1, 5, 8, CARD_CUE - 0.25, CARD_CUE].forEach((frame) => {
      const painted = _getPainted({ scene, frame }).map(({ hooks }) => {
        return hooks;
      });
      assert.deepEqual(painted, [], `${_getSceneName(scene)} f${frame}`);
    });
  });
});

test("only the cards are painted before the hub enters", () => {
  SCENES.forEach((scene) => {
    [13, 16, 20, HUB_CUE - 0.25, HUB_CUE].forEach((frame) => {
      const painted = _getPainted({ scene, frame });
      assert.ok(painted.length > 0, `${_getSceneName(scene)} f${frame}: cards`);
      painted.forEach((layer) => {
        assert.ok(
          _getRight(layer) <= CARDS_END,
          `${_getSceneName(scene)} f${frame}: ${layer.hooks} paints at x${_getRight(layer)}`,
        );
      });
    });
  });
});

test("each source line is painted right after its own cue and not before", () => {
  SCENES.forEach((scene) => {
    LINE_CUES.slice(0, scene.count).forEach((cue, index) => {
      [cue - 0.25, cue, cue + 0.25, cue + 1].forEach((frame) => {
        const lines = _getPainted({ scene, frame }).filter((layer) => {
          return (
            layer.hooks.includes(`data-merge-source="${index}"`) &&
            _getRight(layer) > CARDS_END
          );
        });
        assert.equal(
          lines.length > 0,
          frame > cue,
          `${_getSceneName(scene)}, source ${index}, f${frame}`,
        );
      });
    });
  });
});
