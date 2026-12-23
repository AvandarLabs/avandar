/*
 * The aperture study: a circle opens on the Case hub, shows a recognizable
 * piece of the mapping while the network is still around it, then the mapping
 * is traced in a still, whole frame.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { z } from "zod";
import study from "../../../../storyboards/explainers/study-aperture-detail.json";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type {
  Bounds,
  StudyChanges,
  StudyScene,
} from "./bodyTransitionStudies.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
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
const { getApertureOpenRadius } =
  await import("../../../motion-components/getSceneTransitionStyle");

/** The delivery is a little smaller than the stage it is captured from. */
const CAPTURE_SCALE = study.delivery.width / study.width;

const networkInputSchema = z.object({
  nodes: z.array(
    z.object({
      x: z.number(),
      y: z.number(),
      label: z.string(),
      detail: z.string().optional(),
    }),
  ),
});

/** The named nodes of the network, the hub first. */
function _getNodes({
  plan,
}: StudyScene): z.infer<typeof networkInputSchema>["nodes"] {
  const { content } = plan.beats[0];
  assert.ok(content.kind === "stock");
  return networkInputSchema.parse(content.request.input).nodes;
}

/**
 * The study with its hub near the top left, where the outgoing camera puts it
 * on stage point (360, 320), and a mapping view that has case_id there. The
 * view settles with the overlap, by when both cards have to be whole.
 */
function _makeMovedHubChanges(): StudyChanges {
  const [hub, ...others] = _getNodes(makeStudyScene({ study }));
  return {
    outgoingInput: { nodes: [{ ...hub, x: 93, y: 147.4 }, ...others] },
    incomingCamera: [0, 16, 24].map((at) => {
      const y = at < 24 ? 365 : 310.8;
      return { at, x: 480, y, zoom: 1.36, ease: "glide" };
    }),
    transition: { origin: { x: 360, y: 320 } },
  };
}

/** Labels as long as the mapping accepts. */
const LONG_LABELS = {
  mappings: [
    { source: "reporting_case_ref", target: "Case reference", type: "string" },
    { source: "residence_district", target: "Residence area", type: "string" },
    { source: "symptom_onset_date", target: "Onset of signs", type: "date" },
  ],
};
const VARIANTS: ReadonlyArray<{ name: string; changes: StudyChanges }> = [
  { name: "as authored", changes: {} },
  { name: "with a moved hub", changes: _makeMovedHubChanges() },
  { name: "with longer labels", changes: { incomingInput: LONG_LABELS } },
  { name: "without checks", changes: { incomingInput: { showChecks: false } } },
];

/** Every variant at every overlap, fitted to classic. */
const SCENES = VARIANTS.flatMap(({ name, changes }) => {
  return STUDY_OVERLAPS.map(({ name: length, transition, overlap }) => {
    return {
      name: `${name} at ${length}`,
      scene: makeStudyScene({
        study,
        overlap,
        changes: {
          ...changes,
          transition: { ...changes.transition, ...transition },
        },
      }),
    };
  });
});

function _getOrigin(scene: StudyScene): { x: number; y: number } {
  const { origin } = scene.plan.beats[1].transition;
  assert.ok(origin);
  return origin;
}

/** The nearest and farthest distance from a point to bounds. */
function _getDistances({
  from: { x, y },
  to: { left, top, right, bottom },
}: Readonly<{ from: { x: number; y: number }; to: Bounds }>): {
  nearest: number;
  farthest: number;
} {
  return {
    nearest: Math.hypot(
      Math.max(left - x, 0, x - right),
      Math.max(top - y, 0, y - bottom),
    ),
    farthest: Math.hypot(
      Math.max(x - left, right - x),
      Math.max(y - top, bottom - y),
    ),
  };
}

/** The circle's radius on every whole frame of the overlap. */
function _listRadii(scene: StudyScene): number[] {
  const { props, getProgress } = getStudyTransition(scene);
  return listFrames({ from: 0, until: scene.overlap }).map((frame) => {
    return getProgress(frame) * getApertureOpenRadius(props);
  });
}

function _assertHubOnOrigin(scene: StudyScene): void {
  const [{ x, y }] = _getNodes(scene);
  const origin = _getOrigin(scene);
  listFrames({ from: 198, until: 240 }).forEach((beatFrame) => {
    const hub = toStageBounds({
      ...{ scene, beatIndex: 0, beatFrame },
      bounds: { left: x, top: y, right: x, bottom: y },
    });
    const distance = Math.hypot(hub.left - origin.x, hub.top - origin.y);
    assert.ok(distance <= 4, `f${beatFrame}: ${distance.toFixed(1)} px`);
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

function _assertFirstOpeningShowsArtwork(scene: StudyScene): void {
  const origin = _getOrigin(scene);
  const beatFrame = _listRadii(scene).findIndex((radius) => {
    return radius > 0;
  });
  assert.ok(beatFrame >= 0 && beatFrame <= 1, `opens on f${beatFrame}`);
  const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
  assert.ok(
    [..._getPorts({ scene, beatFrame }), ...labels].some((mark) => {
      return _getDistances({ from: origin, to: mark }).nearest === 0;
    }),
  );
}

/** Incoming labels that are readable with two old names still around them. */
function _listReadableLabels({
  scene,
  beatFrame,
  radius,
}: Readonly<{
  scene: StudyScene;
  beatFrame: number;
  radius: number;
}>): string[] {
  const origin = _getOrigin(scene);
  const names = _getNodes(scene).map(prop("label"));
  const outgoing = { scene, beatIndex: 0, beatFrame: scene.start + beatFrame };
  const outside = getStagePaint(outgoing).labels.filter((label) => {
    return (
      names.includes(label.label) &&
      _getDistances({ from: origin, to: label }).nearest > radius + 4
    );
  });
  const inside = getStagePaint({
    scene,
    beatIndex: 1,
    beatFrame,
  }).labels.filter((label) => {
    return (
      _getDistances({ from: origin, to: label }).farthest <= radius - 4 &&
      (label.bottom - label.top) * CAPTURE_SCALE >= 12
    );
  });
  return outside.length >= 2 ? inside.map(prop("label")) : [];
}

/** The most frames in a row on which one same label is readable. */
function _getLongestReading(scene: StudyScene): number {
  const frames = _listRadii(scene).map((radius, beatFrame) => {
    return _listReadableLabels({ scene, beatFrame, radius });
  });
  const labels = Array.from(new Set(frames.flat()));
  const longest = labels.map((label) => {
    return frames.reduce(
      ({ run, best }, readable) => {
        const current = readable.includes(label) ? run + 1 : 0;
        return { run: current, best: Math.max(best, current) };
      },
      { run: 0, best: 0 },
    ).best;
  });
  return Math.max(0, ...longest);
}

SCENES.forEach(({ name, scene }) => {
  test(`the circle opens on the still hub ${name}`, () => {
    _assertHubOnOrigin(scene);
  });
  test(`the first opening shows incoming artwork ${name}`, () => {
    _assertFirstOpeningShowsArtwork(scene);
  });
  test(`one label is readable inside the network for four frames ${name}`, () => {
    const longest = _getLongestReading(scene);
    assert.ok(longest >= 4, `${longest} consecutive frames`);
  });
});

VARIANTS.forEach(({ name, changes }) => {
  const scene = makeStudyScene({ study, changes });
  const body = getBodyBounds(scene);

  test(`no network label is cut before the circle opens ${name}`, () => {
    listFrames({ from: 0, until: 240 })
      .filter((beatFrame) => {
        return beatFrame % 6 === 0 || beatFrame === 239;
      })
      .forEach((beatFrame) => {
        getStagePaint({ scene, beatIndex: 0, beatFrame }).labels.forEach(
          ({ label, ...inner }) => {
            assert.ok(
              isWithin({ inner, outer: body }),
              `${label} at f${beatFrame}: ${JSON.stringify(inner)}`,
            );
          },
        );
      });
  });

  test(`both cards stay whole from the end of the overlap ${name}`, () => {
    listFrames({ from: 24, until: 240 })
      .filter((beatFrame) => {
        return beatFrame < 60 || beatFrame % 12 === 0;
      })
      .forEach((beatFrame) => {
        const { boxes } = getStagePaint({ scene, beatIndex: 1, beatFrame });
        const cards = boxes.filter(({ left, right }) => {
          return right - left > 300;
        });
        assert.ok(cards.length >= 2, `f${beatFrame}: ${cards.length} cards`);
        cards.forEach((inner) => {
          assert.ok(
            isWithin({ inner, outer: body }),
            `f${beatFrame}: ${JSON.stringify(inner)}`,
          );
        });
      });
  });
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
