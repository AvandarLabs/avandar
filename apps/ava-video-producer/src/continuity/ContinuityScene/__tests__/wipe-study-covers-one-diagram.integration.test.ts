/*
 * The occlusion study: an opaque band covers a finished source merge and
 * uncovers a still decision fork, which then follows its chosen branch.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import study from "../../../../storyboards/explainers/study-occlusion-wipe.json";
import { getWipeBandBounds } from "../../../motion-components/getSceneTransitionStyle";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { Bounds, StudyScene } from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { getTitleAppearFrame } =
  await import("../../ContinuityBeatView/getTitleAppearFrame");
const {
  STUDY_OVERLAPS,
  drawDiagram,
  getBodyBounds,
  getStagePaint,
  getStudyTransition,
  isWithin,
  makeStudyScene,
  toStageBounds,
} = await import("./bodyTransitionStudies.fixtures");

type Choice = Readonly<{
  selectedBranchId: string;
  showUnchosenOutcomes: boolean;
}>;

const CHOICES: ReadonlyArray<Choice & { name: string }> = [
  { selectedBranchId: "local", showUnchosenOutcomes: true },
  { selectedBranchId: "local", showUnchosenOutcomes: false },
  { selectedBranchId: "cloud", showUnchosenOutcomes: true },
  { selectedBranchId: "cloud", showUnchosenOutcomes: false },
].map((choice) => {
  const others = choice.showUnchosenOutcomes ? "shown" : "hidden";
  return {
    ...choice,
    name: `${choice.selectedBranchId}, other outcomes ${others}`,
  };
});

/** Where a beat's camera puts the whole diagram on a frame. */
function _getView(
  options: Readonly<{
    scene: StudyScene;
    beatIndex: number;
    beatFrame: number;
  }>,
): Bounds {
  return toStageBounds({
    ...options,
    bounds: { left: 0, top: 0, right: 960, bottom: 600 },
  });
}

/** One beat draws the same picture from a frame of its own, frame by frame. */
function _assertStandsStill({
  scene,
  beatIndex,
  from,
  frames,
}: Readonly<{
  scene: StudyScene;
  beatIndex: number;
  from: number;
  frames: number;
}>): void {
  const first = { scene, beatIndex, beatFrame: from };
  listFrames({ from, until: from + frames }).forEach((beatFrame) => {
    const current = { ...first, beatFrame };
    assert.deepEqual(_getView(current), _getView(first), `f${beatFrame}`);
    assert.equal(drawDiagram(current), drawDiagram(first), `f${beatFrame}`);
  });
}

/** Where the band is on every frame of the overlap and the one after it. */
function _listBands(scene: StudyScene): Array<{ left: number; right: number }> {
  const { props, getProgress } = getStudyTransition(scene);
  const { band } = props;
  assert.ok(band, "the study's wipe has no band");
  return listFrames({ from: 0, until: scene.overlap + 1 }).map((frame) => {
    return getWipeBandBounds({
      progress: getProgress(frame),
      band,
      width: 1600,
    });
  });
}

STUDY_OVERLAPS.forEach(({ name, transition, overlap }) => {
  const scene = makeStudyScene({ study, overlap, changes: { transition } });

  test(`both diagrams stand still while the band crosses in ${name}`, () => {
    const frames = scene.overlap;
    _assertStandsStill({ scene, beatIndex: 0, from: scene.start, frames });
    _assertStandsStill({ scene, beatIndex: 1, from: 0, frames: frames + 1 });
  });

  test(`the band has passed the title before it appears in ${name}`, () => {
    const appearsAt = getTitleAppearFrame(scene.plan.beats[1]);
    const { left } = _listBands(scene)[appearsAt];
    // The title ends 774 pixels in, measured in a rendered frame.
    assert.ok(left > 774, `f${appearsAt}: the band is at ${left.toFixed(0)}`);
  });

  test(`nothing outgoing is left behind the band in ${name}`, () => {
    const bands = _listBands(scene);
    bands.slice(1).forEach(({ left }, index) => {
      assert.ok(left > bands[index].left, `f${index + 1}`);
    });
    assert.ok(bands[0].right <= 0);
    assert.ok(bands.at(-1)!.left >= 1600);
  });
});

test("every source and the query inputs stay whole until the band", () => {
  const scene = makeStudyScene({ study });
  const outer = getBodyBounds(scene);
  listFrames({ from: 0, until: 216 })
    .filter((beatFrame) => {
      return beatFrame % 6 === 0 || beatFrame === 215;
    })
    .forEach((beatFrame) => {
      const { labels, boxes } = getStagePaint({
        ...{ scene, beatIndex: 0, beatFrame },
      });
      [...labels, ...boxes].forEach((inner) => {
        assert.ok(
          isWithin({ inner, outer }),
          `f${beatFrame}: ${JSON.stringify(inner)}`,
        );
      });
    });
});

/** The coordinates of a path made of straight lines. */
function _getPoints(path: string): number[] {
  return path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
}

/** The route of each branch and its trace, as the fork draws them. */
function _getRoutes(markup: string): {
  routes: Array<{ id: string; points: number[] }>;
  traces: string[];
} {
  return {
    routes: Array.from(
      markup.matchAll(/data-branch-route="([^"]+)"><path d="([^"]+)"/g),
    ).map(([, id, path]) => {
      return { id, points: _getPoints(path) };
    }),
    traces: Array.from(
      markup.matchAll(/data-route-trace="[^"]+"><path d="([^"]+)"/g),
    ).map(([, path]) => {
      return path;
    }),
  };
}

/** Every route that is not chosen ends under its own closed gate. */
function _assertOtherRoutesClosed({
  markup,
  chosenId,
}: Readonly<{ markup: string; chosenId: string }>): void {
  _getRoutes(markup)
    .routes.filter(({ id }) => {
      return id !== chosenId;
    })
    .forEach(({ id, points }) => {
      const gate = new RegExp(
        `<g opacity="1"[^>]*data-closed-gate="${id}"><path d="M([\\d.]+) ([\\d.]+) L([\\d.]+)`,
      ).exec(markup);
      assert.ok(gate, `${id} has no closed gate`);
      const [left, y, right] = gate.slice(1).map(Number);
      const [endX, endY] = points.slice(-2);
      assert.equal(endY, y, id);
      assert.ok(left < endX && endX < right, id);
    });
}

CHOICES.forEach(({ name, ...choice }) => {
  const scene = makeStudyScene({ study, changes: { incomingInput: choice } });
  const settled = { scene, beatIndex: 1, beatFrame: 331 - scene.start };

  test(`the fork rests on one whole path from f331: ${name}`, () => {
    const { routes, traces } = _getRoutes(drawDiagram(settled));
    const chosen = routes.find(propEq("id", choice.selectedBranchId))!;
    assert.equal(traces.length, 1);
    assert.deepEqual(_getPoints(traces[0]), chosen.points);
    const from = settled.beatFrame;
    listFrames({ from, until: 240 }).forEach((beatFrame) => {
      assert.equal(
        drawDiagram({ ...settled, beatFrame }),
        drawDiagram(settled),
        `f${beatFrame}`,
      );
    });
  });

  test(`the whole fork stays in frame: ${name}`, () => {
    const outer = getBodyBounds(scene);
    listFrames({ from: 0, until: 240 })
      .filter((beatFrame) => {
        return beatFrame % 6 === 0;
      })
      .forEach((beatFrame) => {
        const { labels, boxes } = getStagePaint({ ...settled, beatFrame });
        [...labels, ...boxes].forEach((inner) => {
          assert.ok(isWithin({ inner, outer }), `f${beatFrame}`);
        });
      });
  });

  test(`every other route ends on its closed gate: ${name}`, () => {
    _assertOtherRoutesClosed({
      markup: drawDiagram(settled),
      chosenId: choice.selectedBranchId,
    });
  });
});

test("the fork starts only once the band has left", () => {
  const scene = makeStudyScene({ study });
  const getFrame = (beatFrame: number) => {
    return drawDiagram({ scene, beatIndex: 1, beatFrame });
  };
  const firstMove = listFrames({ from: 0, until: 240 }).find((frame) => {
    return getFrame(frame) !== getFrame(0);
  });
  assert.ok(firstMove! > scene.overlap && firstMove! < 60, `f${firstMove}`);
});

[0.8, 1.5].forEach((tempo) => {
  test(`at ${tempo} tempo the path is whole and rests before the end`, () => {
    const patches: VideoThemePatch[] = [
      { other: { video: { semantic: { motion: { tempo } } } } },
    ];
    const scene = makeStudyScene({ study, patches });
    const last = drawDiagram({ scene, beatIndex: 1, beatFrame: 239 });
    const { routes, traces } = _getRoutes(last);
    assert.deepEqual(
      _getPoints(traces[0]),
      routes.find(propEq("id", "local"))!.points,
    );
    assert.equal(drawDiagram({ scene, beatIndex: 1, beatFrame: 180 }), last);
  });
});
