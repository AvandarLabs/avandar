/*
 * The dissolve study: one title over one rectangle, in which a network of
 * names gives way to a table of matching fields without two sets of words.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../../storyboards/explainers/study-graphic-match.json";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type {
  StudyChanges,
  StudyScene,
} from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  STUDY_OVERLAPS,
  drawDiagram,
  getBodyBounds,
  getStagePaint,
  isWithin,
  makeStudyScene,
} = await import("./bodyTransitionStudies.fixtures");
const { drawHandoff } = await import("./drawnHandoff.fixtures");

const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Words fainter than this cannot be read. */
const LEAST_READABLE = 0.02;
/** A longer table without checks, after a smaller network. */
const OTHER_INPUT: Readonly<StudyChanges> = {
  outgoingInput: {
    nodes: [
      { x: 480, y: 288, label: "Case", detail: "ENTITY" },
      { x: 235, y: 190, label: "Identifier" },
      { x: 250, y: 410, label: "District" },
      { x: 730, y: 300, label: "Facility" },
    ],
    edges: [
      [1, 0],
      [2, 0],
      [0, 3],
    ],
  },
  incomingInput: {
    mappings: [
      { source: "case_id", target: "Identifier", type: "string" },
      { source: "district_name", target: "District", type: "string" },
      { source: "onset_date", target: "Onset", type: "date" },
      { source: "facility_id", target: "Facility", type: "string" },
    ],
    showChecks: false,
  },
};
const INPUTS = [
  { name: "the authored rows", changes: {}, rows: 3 },
  { name: "four rows without checks", changes: OTHER_INPUT, rows: 4 },
];

/** The table's two headings, then the source column of each row. */
const TABLE_WORDS = [
  "Source columns",
  "Case attributes",
  "case_id",
  "district_name",
  "onset_date",
  "facility_id",
];

/** How strongly a frame paints each beat's words over the ground. */
function _getWords({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): {
  outgoing: number;
  incoming: number;
} {
  const [outgoing, incoming] = drawHandoff({ scene, frame }).beats;
  const covered = incoming?.opacity ?? 0;
  return {
    outgoing: outgoing ? outgoing.ink * (1 - covered) : 0,
    incoming: incoming ? incoming.ink * covered : 0,
  };
}

THEMES.forEach((themeId) => {
  test(`one title stands still through the whole film in ${themeId}`, () => {
    const scene = makeStudyScene({ study, themeId });
    const [settled] = drawHandoff({ scene, frame: 60 }).titles;
    listFrames({ from: 60, until: 456 }).forEach((frame) => {
      const { titles } = drawHandoff({ scene, frame });
      assert.equal(titles.length, 1, `f${frame}: ${titles.length} titles`);
      const { text, opacity, style } = titles[0];
      assert.equal(text, settled.text, `f${frame}`);
      assert.equal(opacity, 1, `f${frame}`);
      assert.equal(style, settled.style, `f${frame}: the title moves`);
    });
  });
});

INPUTS.forEach(({ name, changes }) => {
  STUDY_OVERLAPS.forEach(({ name: length, transition, overlap }) => {
    test(`never two readable sets of words, ${name}, ${length}`, () => {
      const scene = makeStudyScene({
        study,
        overlap,
        changes: { ...changes, transition },
      });
      listFrames({
        from: scene.start * 4,
        until: (scene.start + scene.overlap) * 4,
      }).forEach((quarter) => {
        const frame = quarter / 4;
        const { outgoing, incoming } = _getWords({ scene, frame });
        assert.ok(
          Math.min(outgoing, incoming) < LEAST_READABLE,
          `f${frame}: ${outgoing} over ${incoming}`,
        );
      });
      const after = _getWords({ scene, frame: scene.start + scene.overlap });
      assert.deepEqual(after, { outgoing: 0, incoming: 1 });
    });
  });
});

test("the old words are read until f224 and the new ones come from f231", () => {
  const scene = makeStudyScene({ study });
  assert.ok(_getWords({ scene, frame: 224 }).outgoing > 0.6);
  assert.ok(_getWords({ scene, frame: 229 }).outgoing > 0);
  [230, 230.75].forEach((frame) => {
    assert.deepEqual(_getWords({ scene, frame }), { outgoing: 0, incoming: 0 });
  });
  assert.equal(_getWords({ scene, frame: 231 }).incoming, 0);
  assert.ok(_getWords({ scene, frame: 232 }).incoming > 0.1);
  assert.ok(_getWords({ scene, frame: 236 }).incoming > 0.8);
});

test("the shapes of the coming picture grow stronger from f217 to f238", () => {
  const scene = makeStudyScene({ study });
  listFrames({ from: 217, until: 239 }).reduce((before, frame) => {
    const { opacity } = drawHandoff({ scene, frame }).beats[1]!;
    assert.ok(opacity > before && opacity < 1, `f${frame}: ${opacity}`);
    return opacity;
  }, 0);
});

test("both pictures use one rectangle from f180 to f290", () => {
  const scene = makeStudyScene({ study });
  const pose = drawHandoff({ scene, frame: 180 }).beats[0]!.viewBox;
  listFrames({ from: 180, until: 291 }).forEach((frame) => {
    drawHandoff({ scene, frame }).beats.forEach((beat) => {
      assert.equal(beat?.viewBox ?? pose, pose, `f${frame}`);
      assert.equal(beat?.shift ?? 0, 0, `f${frame}`);
    });
  });
});

INPUTS.forEach(({ name, changes, rows }) => {
  test(`the table is finished, whole and still from f216, ${name}`, () => {
    THEMES.forEach((themeId) => {
      const scene = makeStudyScene({ study, changes, themeId });
      const draw = (frame: number) => {
        return drawDiagram({
          scene,
          beatIndex: 1,
          beatFrame: frame - scene.start,
        });
      };
      const outer = getBodyBounds(scene);
      const inset = {
        left: outer.left + 24,
        right: outer.right - 24,
        top: outer.top,
        bottom: outer.bottom,
      };
      [216, 240, 300, 420, 455].forEach((frame) => {
        assert.equal(draw(frame), draw(455), `f${frame} still moves`);
      });
      const { labels, boxes } = getStagePaint({
        scene,
        beatIndex: 1,
        beatFrame: 24,
      });
      const words = labels.map(({ label }) => {
        return label;
      });
      TABLE_WORDS.slice(0, 2 + rows).forEach((word) => {
        assert.ok(words.includes(word), `${word} is missing`);
      });
      [...labels, ...boxes].forEach((inner) => {
        assert.ok(isWithin({ inner, outer: inset }), JSON.stringify(inner));
      });
    });
  });
});

test("the film opens on every name and plays on from its first frame", () => {
  const scene = makeStudyScene({ study });
  const options = { scene, beatIndex: 0, beatFrame: 0 };
  const names = getStagePaint(options).labels.map(({ label }) => {
    return label;
  });
  ["Case", "Identifier", "District", "Descriptor", "Visit"]
    .concat("Facility", "Relationship")
    .forEach((name) => {
      assert.ok(names.includes(name), `${name} is missing`);
    });
  assert.notEqual(
    drawDiagram(options),
    drawDiagram({ ...options, beatFrame: 1 }),
  );
});

test("every name of the network is whole in all four themes", () => {
  THEMES.forEach((themeId) => {
    INPUTS.forEach(({ changes }) => {
      const scene = makeStudyScene({ study, changes, themeId });
      const outer = getBodyBounds(scene);
      listFrames({ from: 0, until: 216 })
        .filter((frame) => {
          return frame % 6 === 0;
        })
        .forEach((beatFrame) => {
          const options = { scene, beatIndex: 0, beatFrame };
          getStagePaint(options).labels.forEach((inner) => {
            assert.ok(
              isWithin({ inner, outer }),
              `${themeId} f${beatFrame}: ${inner.label} is cut`,
            );
          });
        });
    });
  });
});
