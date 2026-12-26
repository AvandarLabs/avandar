/*
 * Three explainer films move a camera over stock graphics. These rules hold
 * their camera to the parts of a graphic that the film is telling about.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { CameraTrack } from "../../../motion-components/CameraTrack/CameraTrack";
import { NodeTraversal } from "../../../stock/graphics-networks/NodeTraversal/NodeTraversal";
import { RadialNetwork } from "../../../stock/graphics-networks/RadialNetwork/RadialNetwork";
import { DecisionFork } from "../../../stock/presets/DecisionFork/DecisionFork";
import { inputSchema as forkInputSchema } from "../../../stock/presets/DecisionFork/DecisionFork.schema";
import { nodeTraversalInputSchema } from "../../../stock/presets/NodeTraversal/NodeTraversal.schema";
import {
  isInside,
  isOverlapping,
} from "../../../stock/presets/PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { QueryColumnCacheGrowth } from "../../../stock/presets/QueryColumnCacheGrowth/QueryColumnCacheGrowth";
import { inputSchema as cacheInputSchema } from "../../../stock/presets/QueryColumnCacheGrowth/QueryColumnCacheGrowth.schema";
import { radialNetworkInputSchema } from "../../../stock/presets/RadialNetwork/RadialNetwork.schema";
import {
  GRAPHIC,
  makeFilmCamera,
  type FilmCamera,
  type Part,
  type Shot,
} from "./filmCamera.fixtures";

type FilmRule = Readonly<{
  film: string;
  /** What the graphic does while all of it is in view. */
  action: string;
  /** The last beat frame on which nothing has left the view yet. */
  wholeUntil: number;
  /** A word that may be out of view earlier, as the stage repeats it. */
  repeatedWord?: string;
  /** The words that the closer view after that may leave out, if any. */
  introduction?: RegExp;
  camera: FilmCamera;
}>;

const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Room between a part and the edge of the view, in stage pixels. */
const LEAST_MARGIN = 6;
/** The furthest a corner of the graphic may move between two frames. */
const LARGEST_STEP = 24;

const FILMS: readonly FilmRule[] = [
  {
    film: "film-product-to-qetl",
    action: "the contact with the chosen outcome",
    wholeUntil: 163,
    introduction: /^Where should this request run\?$/,
    camera: makeFilmCamera({
      film: "film-product-to-qetl",
      presetId: "decision-fork",
      Preset: DecisionFork,
      inputSchema: forkInputSchema,
    }),
  },
  {
    film: "film-product-to-ontology",
    action: "every step of the route",
    wholeUntil: 163,
    introduction: /^A selected path through a connected system$/,
    camera: makeFilmCamera({
      film: "film-product-to-ontology",
      presetId: "node-traversal",
      Preset: NodeTraversal,
      inputSchema: nodeTraversalInputSchema,
    }),
  },
  {
    film: "film-product-to-ontology",
    action: "the links of the case to its context",
    wholeUntil: 161,
    camera: makeFilmCamera({
      film: "film-product-to-ontology",
      presetId: "radial-network",
      Preset: RadialNetwork,
      inputSchema: radialNetworkInputSchema,
    }),
  },
  {
    film: "film-qetl-motion",
    action: "the commit of the new column",
    wholeUntil: 177,
    // The stage's own footer says that the data is fictional.
    repeatedWord: "Fictional example",
    introduction: /^(Before|After|Fictional example)$|[∖∪⊆]/,
    camera: makeFilmCamera({
      film: "film-qetl-motion",
      presetId: "query-column-cache-growth",
      Preset: QueryColumnCacheGrowth,
      inputSchema: cacheInputSchema,
    }),
  },
];

/** Every third frame from one frame up to another. */
function _getSampledFrames({
  from,
  until,
}: Readonly<{ from: number; until: number }>): number[] {
  return Array.from({ length: Math.ceil((until - from) / 3) }, (_, index) => {
    return from + index * 3;
  });
}

function _describe({ word, left, top, right, bottom }: Part): string {
  const edges = [left, top, right, bottom].map(Math.round).join(" ");
  return `${word ?? "a stroke"} at ${edges}`;
}

/** Fails on the first key part that is not whole and clear of the edge. */
function _assertWhole({
  shot: { parts, view, where },
  isKey,
}: Readonly<{ shot: Shot; isKey: (part: Part) => boolean }>): void {
  const room = {
    left: view.left + LEAST_MARGIN,
    top: view.top + LEAST_MARGIN,
    right: view.right - LEAST_MARGIN,
    bottom: view.bottom - LEAST_MARGIN,
  };
  const keyParts = parts.filter(isKey);
  assert.ok(keyParts.length > 0, `${where}: nothing to look at`);
  keyParts.forEach((part) => {
    assert.ok(isInside(part, room), `${where}: ${_describe(part)}`);
  });
}

/** Fails on the first word that the edge of the view cuts through. */
function _assertNoWordCut({ parts, view, where }: Shot): void {
  parts
    .filter(({ word }) => {
      return word !== undefined;
    })
    .forEach((part) => {
      const isWhole = isInside(part, view);
      const isAway = !isOverlapping(part, view);
      assert.ok(isWhole || isAway, `${where}: ${_describe(part)}`);
    });
}

/** Two opposite corners of the graphic as the camera shows them. */
function _getCorners({
  keys,
  frame,
}: Readonly<{ keys: FilmCamera["keys"]; frame: number }>): number[][] {
  const { x, y, zoom } = CameraTrack.getPose({
    ...{ keys, frame, viewport: GRAPHIC },
  });
  return [
    [-x * zoom, -y * zoom],
    [(GRAPHIC.width - x) * zoom, (GRAPHIC.height - y) * zoom],
  ];
}

FILMS.forEach(({ film, action, wholeUntil, repeatedWord, camera }) => {
  THEMES.forEach((themeName) => {
    test(`all of the graphic is in view for ${action}: ${film} in ${themeName}`, () => {
      _getSampledFrames({ from: 0, until: wholeUntil + 1 }).forEach((frame) => {
        _assertWhole({
          shot: camera.getShot({ frame, themeName }),
          isKey: ({ word }) => {
            return word === undefined || word !== repeatedWord;
          },
        });
      });
    });
  });
});

FILMS.forEach(({ film, action, wholeUntil, introduction, camera }) => {
  THEMES.forEach((themeName) => {
    test(`the view stays whole after ${action}: ${film} in ${themeName}`, () => {
      const until = camera.duration;
      _getSampledFrames({ from: wholeUntil, until }).forEach((frame) => {
        _assertWhole({
          shot: camera.getShot({ frame, themeName }),
          isKey: ({ word }) => {
            return word === undefined || !introduction?.test(word);
          },
        });
      });
    });

    test(`a resting camera on ${action} cuts no word: ${film} in ${themeName}`, () => {
      camera.keys.forEach(({ at }) => {
        _assertNoWordCut(camera.getShot({ frame: at, themeName }));
      });
    });
  });
});

FILMS.forEach(({ film, action, camera: { keys, duration } }) => {
  test(`the camera on ${action} never jumps: ${film}`, () => {
    for (let frame = 1; frame < duration; frame += 1) {
      const before = _getCorners({ keys, frame: frame - 1 });
      _getCorners({ keys, frame }).forEach(([x, y], corner) => {
        const step = Math.hypot(x - before[corner][0], y - before[corner][1]);
        assert.ok(step <= LARGEST_STEP, `f${frame}: ${step.toFixed(1)}`);
      });
    }
  });

  test(`the beat with ${action} opens and closes wide: ${film}`, () => {
    [keys[0], keys.at(-1)!].forEach(({ x, y, zoom }) => {
      assert.deepEqual([x, y, zoom], [480, 300, 1]);
    });
  });
});
