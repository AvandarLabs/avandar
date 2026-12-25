/*
 * The record study: a person opens a case and reads one value, and the next
 * picture walks from that case to the two visits the value adds up.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import fixtures from "../../../../avandar-adapter/fixtures.json";
import study from "../../../../storyboards/explainers/study-record-to-relationships.json";
import { getInkGapToBox } from "../../../stock/graphics-networks/NodeTraversal/__tests__/traversalInk";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import { CONTINUITY_CATALOG } from "../../isSceneEntry";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { getBodyBounds, getStagePaint, isWithin } =
  await import("./bodyTransitionStudies.fixtures");
const { drawHandoff } = await import("./drawnHandoff.fixtures");
const {
  getClearSpace,
  getProductFrame,
  getWalkInput,
  getWalkReach,
  listRecordTags,
  listWalkBounds,
  makeRecordScene,
  readRecordInk,
  readRecordWalk,
} = await import("./recordStudy.fixtures");

const FILM_FRAMES = 450;
const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Words fainter than this cannot be read. */
const LEAST_READABLE = 0.02;
/** The film frame on which each beat is on its own. */
const WALK_STARTS_AT = 226;
const WALK_ALONE_FROM = 250;
/** The frames every settled check samples. */
const HELD_FRAMES = [250, 264, 290, 330, 370, 400, 449];

const RECORD = fixtures.cases.find(propEq("case_id", "HF-0001"))!;
const VISITS = fixtures.visits.filter(propEq("case_id", RECORD.case_id));

/** Frames of the walk's own beat. */
function _toBeatFrame(frame: number): number {
  return frame - WALK_STARTS_AT;
}

test("the film is as long as its beats, its captions and its catalog say", () => {
  const { plan, start, overlap } = makeRecordScene();
  const [shot] = study.shots;
  assert.equal(shot.durationInFrames, FILM_FRAMES);
  assert.deepEqual([start, overlap], [WALK_STARTS_AT, 24]);
  assert.equal(start + plan.beats[1].duration, FILM_FRAMES);
  assert.equal(
    CONTINUITY_CATALOG.find(propEq("id", study.id))?.frames,
    FILM_FRAMES,
  );
  study.narration.forEach(({ beatId, startFrame, endFrame }) => {
    const beat = plan.beats.find(propEq("id", beatId))!;
    assert.ok(startFrame >= 0 && endFrame > startFrame, beatId);
    assert.ok(endFrame <= beat.duration, `${beatId} outlasts its beat`);
  });
  const { content } = plan.beats[1];
  assert.ok(content.kind === "stock" && content.camera);
  assert.ok(content.camera.at(-1)!.at <= 218);
});

test("the interface shows the list, the click and the open case on time", () => {
  const scene = makeRecordScene();
  // The adapter opens the case 8 frames after the click on product frame 350,
  // and moves the pointer to the kits from 458 to 470.
  [
    [0, 258],
    [92, 350],
    [100, 358],
    [212, 470],
  ].forEach(([frame, productFrame]) => {
    assert.equal(getProductFrame({ scene, frame }), productFrame);
  });
  assert.equal(getProductFrame({ scene, frame: WALK_ALONE_FROM }), undefined);
});

test("every fact in the walk is in the case's fixture", () => {
  const { nodes, route, edges } = getWalkInput(makeRecordScene());
  const kits = VISITS.map(({ supply_kits_delivered }) => {
    return Number(supply_kits_delivered);
  });
  const sum = kits.reduce((total, count) => {
    return total + count;
  }, 0);
  const visits = VISITS.map(({ visit_id }, index) => {
    const count = kits[index];
    return [`${count} ${count === 1 ? "kit" : "kits"}`, visit_id];
  });
  assert.deepEqual(
    nodes.map(({ label, detail }) => {
      return [label, detail];
    }),
    [
      ["Case", RECORD.case_id],
      ["Identity", "case_id"],
      ["Field", "supply_kits_delivered"],
      ["Mapping", "sum of visits"],
      ...visits,
      [`${kits.join("+")}=${sum}`, "Value"],
    ],
  );
  const steps = route.map((index) => {
    return nodes[index].detail;
  });
  assert.deepEqual(steps, [
    RECORD.case_id,
    "supply_kits_delivered",
    "sum of visits",
    ...VISITS.map(({ visit_id }) => {
      return visit_id;
    }),
    "Value",
  ]);
  route.slice(1).forEach((to, index) => {
    assert.ok(
      edges.some(([from, end]) => {
        return from === route[index] && end === to;
      }),
      `no edge into ${nodes[to].label}`,
    );
  });
});

THEMES.forEach((themeId) => {
  test(`one tag names the case from f200 to the end in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    listFrames({ from: 0, until: 200 }).forEach((frame) => {
      const visible = listRecordTags({ scene, frame }).filter(({ opacity }) => {
        return opacity > 0;
      });
      assert.equal(visible.length, 0, `f${frame}: the tag is early`);
    });
    const [settled] = listRecordTags({ scene, frame: 300 });
    assert.equal(settled.label, RECORD.case_id);
    listFrames({ from: 200, until: FILM_FRAMES }).forEach((frame) => {
      const tags = listRecordTags({ scene, frame });
      assert.equal(tags.length, 1, `f${frame}: ${tags.length} tags`);
      const [{ opacity, ...tag }] = tags;
      assert.ok(opacity > 0 && (frame < 218 || opacity === 1), `f${frame}`);
      (["left", "top", "right", "bottom"] as const).forEach((side) => {
        const moved = Math.abs(tag[side] - settled[side]);
        assert.ok(moved < 1, `f${frame}: moves ${moved}`);
      });
    });
  });
});

THEMES.forEach((themeId) => {
  test(`the tag keeps clear of the walk in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    const [tag] = listRecordTags({ scene, frame: 300 });
    HELD_FRAMES.forEach((frame) => {
      const beatFrame = _toBeatFrame(frame);
      listWalkBounds({ scene, beatFrame }).forEach((second) => {
        const space = getClearSpace({ first: tag, second });
        assert.ok(space >= 24, `f${frame}: ${JSON.stringify(second)}`);
      });
    });
  });
});

THEMES.forEach((themeId) => {
  test(`never two readable sets of words in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    listFrames({ from: WALK_STARTS_AT * 4, until: WALK_ALONE_FROM * 4 })
      .map((quarter) => {
        return quarter / 4;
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
    const landed = drawHandoff({ scene, frame: WALK_ALONE_FROM }).beats[1]!;
    assert.deepEqual([landed.opacity, landed.ink], [1, 1]);
  });
});

THEMES.forEach((themeId) => {
  test(`the walk's words stay 24 units inside the picture in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    const { left, top, right, bottom } = getBodyBounds(scene);
    const outer = {
      left: left + 24,
      top: top + 24,
      right: right - 24,
      bottom: bottom - 24,
    };
    listFrames({ from: WALK_ALONE_FROM, until: FILM_FRAMES })
      .filter((frame) => {
        return frame % 5 === 0 || HELD_FRAMES.includes(frame);
      })
      .forEach((frame) => {
        const beatFrame = _toBeatFrame(frame);
        const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
        const words = labels.map(({ label }) => {
          return label;
        });
        getWalkInput(scene).nodes.forEach(({ label, detail }) => {
          assert.ok(words.includes(label) && words.includes(detail!), label);
        });
        labels.forEach((inner) => {
          assert.ok(
            isWithin({ inner, outer }),
            `f${frame}: ${JSON.stringify(inner)}`,
          );
        });
      });
  });
});

THEMES.forEach((themeId) => {
  test(`the walk reaches each node in order in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    const { nodes, route } = getWalkInput(scene);
    const reach = getWalkReach(scene).node;
    const arrivals = route.slice(1).map((nodeIndex) => {
      return listFrames({ from: WALK_STARTS_AT, until: FILM_FRAMES }).find(
        (frame) => {
          const beatFrame = _toBeatFrame(frame);
          return readRecordWalk({ scene, beatFrame }).visited[nodeIndex];
        },
      );
    });
    arrivals.reduce<number>((before, arrival, hop) => {
      assert.ok(arrival && arrival > before, `step ${hop + 1}: f${arrival}`);
      assert.ok(arrival <= 374, `step ${hop + 1} ends on f${arrival}`);
      const { trails } = readRecordInk({
        scene,
        beatFrame: _toBeatFrame(arrival),
      });
      const trail = trails.filter(propEq("owner", `${hop}`)).at(-1)!;
      const ends = [
        { point: trail.points[0], node: nodes[route[hop]] },
        { point: trail.points.at(-1)!, node: nodes[route[hop + 1]] },
      ];
      ends.forEach(({ point, node }) => {
        const gap = Math.hypot(point.x - node.x, point.y - node.y) - reach;
        assert.ok(Math.abs(gap) < 1.5, `${node.label}: ${gap} from its edge`);
      });
      return arrival;
    }, WALK_ALONE_FROM);
  });
});

THEMES.forEach((themeId) => {
  test(`the summary waits for the last step in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    const { nodes, route } = getWalkInput(scene);
    const whole = route
      .map((index) => {
        return nodes[index].label;
      })
      .join(" → ");
    const read = (frame: number) => {
      return readRecordWalk({ scene, beatFrame: _toBeatFrame(frame) }).summary;
    };
    listFrames({ from: WALK_STARTS_AT, until: 371 }).forEach((frame) => {
      assert.equal(read(frame), undefined, `f${frame}`);
    });
    listFrames({ from: 375, until: FILM_FRAMES }).forEach((frame) => {
      assert.equal(read(frame), whole, `f${frame}`);
    });
  });
});

test("the walk holds still until the interface is gone", () => {
  const scene = makeRecordScene();
  const first = readRecordWalk({ scene, beatFrame: 0 });
  assert.deepEqual(first.visited, [true, ...Array(6).fill(false)]);
  listFrames({ from: WALK_STARTS_AT, until: WALK_ALONE_FROM + 7 }).forEach(
    (frame) => {
      const walk = readRecordWalk({ scene, beatFrame: _toBeatFrame(frame) });
      assert.deepEqual(walk, first, `f${frame} already moves`);
    },
  );
});

THEMES.forEach((themeId) => {
  test(`the walking mark passes no word in ${themeId}`, () => {
    const scene = makeRecordScene({ themeId });
    const halfWidth = getWalkReach(scene).marker;
    // The words stand still from the first frame of the beat.
    const { shafts, labels } = readRecordInk({ scene, beatFrame: 0 });
    assert.equal(labels.length, 14);
    listFrames({ from: WALK_ALONE_FROM * 4, until: 380 * 4 }).forEach(
      (quarter) => {
        const beatFrame = _toBeatFrame(quarter / 4);
        const { marker } = readRecordWalk({ scene, beatFrame });
        const stroke = { ...shafts[0], points: [marker], halfWidth };
        labels.forEach((box) => {
          const gap = getInkGapToBox({ stroke, box });
          assert.ok(gap >= 1, `f${quarter / 4}: ${gap} from ${box.text}`);
        });
      },
    );
  });
});

test("the node beside the route never gets an accent", () => {
  const scene = makeRecordScene();
  const { nodes } = getWalkInput(scene);
  const identity = nodes.findIndex(propEq("label", "Identity"));
  const { nodes: still } = readRecordWalk({ scene, beatFrame: 0 });
  listFrames({ from: WALK_STARTS_AT, until: FILM_FRAMES }).forEach((frame) => {
    const walk = readRecordWalk({ scene, beatFrame: _toBeatFrame(frame) });
    assert.equal(walk.nodes[identity], still[identity], `f${frame}`);
  });
});
