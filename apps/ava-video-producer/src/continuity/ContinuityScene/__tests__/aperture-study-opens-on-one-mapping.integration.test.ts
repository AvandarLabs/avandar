/*
 * The aperture study: a circle opens on the Case hub, shows a recognizable
 * piece of the mapping while the network is still around it, then the mapping
 * is traced in a still, whole frame.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined, prop } from "@avandar/utils";
import study from "../../../../storyboards/explainers/study-aperture-detail.json";
import {
  listFrames,
  makeDiagramViewPatch,
} from "../../ContinuityToken/ContinuityToken.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { Bounds, StudyScene } from "./bodyTransitionStudies.fixtures";
import type { Opening } from "./drawnStudyScene.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { drawDiagram, getStagePaint, makeStudyScene, toStageBounds } =
  await import("./bodyTransitionStudies.fixtures");
const { drawScene, getDistances, getDrawnPoint, getOpening, getRingCenter } =
  await import("./drawnStudyScene.fixtures");
const { THEMED_SCENES, VARIANT_SCENES, getNodes, listOpenings } =
  await import("./apertureStudy.fixtures");

/** The delivery is a little smaller than the stage it is captured from. */
const CAPTURE_SCALE = study.delivery.width / study.width;

/** The hub stands still under the ring, then under the opening. */
function _assertHubOnOrigin(scene: Readonly<StudyScene>): void {
  const [point] = getNodes(scene);
  const { start, overlap } = scene;
  listFrames({ from: start - 17, until: start + overlap }).forEach((frame) => {
    const drawn = drawScene({ scene, frame });
    const hub = getDrawnPoint({ drawn, beatIndex: 0, point });
    const marks = [
      getRingCenter(drawn),
      frame >= start ? getOpening(drawn) : undefined,
    ].filter(isDefined);
    assert.ok(marks.length > 0, `f${frame}: nothing marks the hub`);
    marks.forEach((mark) => {
      const distance = Math.hypot(hub.x - mark.x, hub.y - mark.y);
      assert.ok(distance <= 1, `f${frame}: ${distance.toFixed(1)} px`);
    });
  });
}

/** Incoming port dots, which the diagram draws with a radius of 5. */
function _getPorts(
  options: Readonly<{ scene: StudyScene; beatFrame: number }>,
): Bounds[] {
  const frame = { ...options, beatIndex: 1 };
  return Array.from(
    drawDiagram(frame).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="5"/g),
  ).map(([, x, y]) => {
    const [left, top] = [Number(x) - 5, Number(y) - 5];
    return toStageBounds({
      ...frame,
      bounds: { left, top, right: left + 10, bottom: top + 10 },
    });
  });
}

function _assertFirstOpeningShowsArtwork(scene: Readonly<StudyScene>): void {
  const openings = listOpenings(scene);
  const beatFrame = openings.findIndex(({ radius }) => {
    return radius > 0;
  });
  assert.ok(beatFrame >= 0 && beatFrame <= 1, `opens on f${beatFrame}`);
  const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
  assert.ok(
    [..._getPorts({ scene, beatFrame }), ...labels].some((mark) => {
      return (
        getDistances({ from: openings[beatFrame], to: mark }).nearest === 0
      );
    }),
  );
}

/** Incoming labels the opening shows whole, with two old names around it. */
function _listReadableLabels({
  scene,
  beatFrame,
  opening,
}: Readonly<{
  scene: StudyScene;
  beatFrame: number;
  opening: Opening;
}>): string[] {
  const names = getNodes(scene).map(prop("label"));
  const outgoing = { scene, beatIndex: 0, beatFrame: scene.start + beatFrame };
  const outside = getStagePaint(outgoing).labels.filter((label) => {
    return (
      names.includes(label.label) &&
      getDistances({ from: opening, to: label }).nearest > opening.radius + 4
    );
  });
  const inside = getStagePaint({
    scene,
    beatIndex: 1,
    beatFrame,
  }).labels.filter((label) => {
    return (
      getDistances({ from: opening, to: label }).farthest <=
        opening.radius - 4 && (label.bottom - label.top) * CAPTURE_SCALE >= 12
    );
  });
  return outside.length >= 2 ? inside.map(prop("label")) : [];
}

/** The most frames in a row on which three same labels are readable. */
function _getLongestReading(scene: Readonly<StudyScene>): number {
  const frames = listOpenings(scene).map((opening, beatFrame) => {
    return _listReadableLabels({ scene, beatFrame, opening });
  });
  const labels = Array.from(new Set(frames.flat()));
  const runs = labels.map((label) => {
    return frames.reduce(
      ({ run, best }, readable) => {
        const current = readable.includes(label) ? run + 1 : 0;
        return { run: current, best: Math.max(best, current) };
      },
      { run: 0, best: 0 },
    ).best;
  });
  const [, , third = 0] = runs.sort((left, right) => {
    return right - left;
  });
  return third;
}

[...VARIANT_SCENES, ...THEMED_SCENES].forEach(({ name, scene }) => {
  test(`the circle opens on the still hub ${name}`, () => {
    _assertHubOnOrigin(scene);
  });
  test(`the first opening shows incoming artwork ${name}`, () => {
    _assertFirstOpeningShowsArtwork(scene);
  });
  test(`three labels are whole inside the network for four frames ${name}`, () => {
    const longest = _getLongestReading(scene);
    assert.ok(longest >= 4, `${longest} consecutive frames`);
  });
});

test("the circle stays on the hub in a theme that never zooms in", () => {
  const patches = [makeDiagramViewPatch({ zoomMax: 1 })];
  _assertHubOnOrigin(makeStudyScene({ study, patches }));
});

/** How much of each connector is traced, and how many of them are ticked. */
function _getLinks({
  scene,
  beatFrame,
}: Readonly<{ scene: StudyScene; beatFrame: number }>): {
  traced: number[];
  checks: number;
  markup: string;
} {
  const markup = drawDiagram({ scene, beatIndex: 1, beatFrame });
  return {
    markup,
    traced: Array.from(markup.matchAll(/stroke-dashoffset="([-\d.e]+)"/g)).map(
      ([, offset]) => {
        return 1 - Number(offset);
      },
    ),
    checks: Array.from(markup.matchAll(/<path d="M[\d.]+ [\d.]+ l/g)).length,
  };
}

test("the three links are traced and checked in the open frame, then rest", () => {
  const scene = makeStudyScene({ study });
  const getLinks = (frame: number) => {
    return _getLinks({ scene, beatFrame: frame - scene.start });
  };
  // Nothing is traced while the circle is still opening.
  assert.equal(getLinks(216).markup, getLinks(240).markup);
  assert.ok(
    getLinks(240).traced.every((share) => {
      return share <= 0;
    }),
  );
  // No route is ticked before it has reached its target.
  listFrames({ from: 241, until: 318 }).forEach((frame) => {
    const { traced, checks } = getLinks(frame);
    const landed = traced.filter((share) => {
      return share >= 1;
    }).length;
    assert.ok(checks <= landed, `f${frame}: ${checks} ticks, ${landed} landed`);
  });
  const settled = getLinks(318);
  assert.deepEqual(settled.traced, [1, 1, 1]);
  assert.equal(settled.checks, 3);
  listFrames({ from: 319, until: 456 }).forEach((frame) => {
    assert.equal(getLinks(frame).markup, settled.markup, `f${frame}`);
  });
});

test("a mapping without checks still traces its three links", () => {
  const scene = makeStudyScene({
    study,
    changes: { incomingInput: { showChecks: false } },
  });
  const { traced, checks } = _getLinks({ scene, beatFrame: 102 });
  assert.deepEqual(traced, [1, 1, 1]);
  assert.equal(checks, 0);
});

[0.8, 1.5].forEach((tempo) => {
  test(`at ${tempo} tempo the links rest well before the study ends`, () => {
    const patches: VideoThemePatch[] = [
      { other: { video: { semantic: { motion: { tempo } } } } },
    ];
    const scene = makeStudyScene({ study, patches });
    const last = _getLinks({ scene, beatFrame: 239 });
    assert.deepEqual(last.traced, [1, 1, 1]);
    assert.equal(last.checks, 3);
    assert.equal(_getLinks({ scene, beatFrame: 180 }).markup, last.markup);
  });
});
