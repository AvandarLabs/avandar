/*
 * The aperture study in every variant, overlap and theme it has to survive.
 * Import it after both kinds of test hooks.
 */
import assert from "node:assert/strict";
import { z } from "zod";
import study from "../../../../storyboards/explainers/study-aperture-detail.json";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import {
  getBodyBounds,
  getStagePaint,
  isWithin,
  makeStudyScene,
  STUDY_OVERLAPS,
} from "./bodyTransitionStudies.fixtures";
import {
  drawScene,
  getDistances,
  getOpening,
} from "./drawnStudyScene.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type {
  Bounds,
  StudyChanges,
  StudyScene,
} from "./bodyTransitionStudies.fixtures";
import type { Opening } from "./drawnStudyScene.fixtures";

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
export function getNodes({
  plan,
}: Readonly<StudyScene>): z.infer<typeof networkInputSchema>["nodes"] {
  const { content } = plan.beats[0];
  assert.ok(content.kind === "stock");
  return networkInputSchema.parse(content.request.input).nodes;
}

/** A camera route that leaves its first view on one frame for another. */
function _makeRoute({
  from,
  to,
  leaves,
  arrives,
}: Readonly<{
  from: object;
  to: object;
  leaves: number;
  arrives: number;
}>): object[] {
  return [
    { at: 0, ...from, ease: "glide" },
    { at: leaves, ...from, ease: "glide" },
    { at: arrives, ...to, ease: "glide" },
  ];
}

/**
 * The study with its hub near the top left, where the outgoing camera puts it
 * on stage point (360, 320), and a mapping view that has the source columns
 * there before it pulls back to the whole mapping.
 */
function _makeMovedHubChanges(): StudyChanges {
  const [hub, ...others] = getNodes(makeStudyScene({ study }));
  const on = { x: 90, y: 143.7 };
  return {
    outgoingInput: { nodes: [{ ...hub, ...on }, ...others] },
    outgoingCamera: _makeRoute({
      from: { x: 480, y: 300, zoom: 1 },
      to: { x: 487.2, y: 289, zoom: 1.15 },
      leaves: 57,
      arrives: 150,
    }),
    incomingCamera: _makeRoute({
      from: { x: 447.6, y: 412.5, zoom: 1.6 },
      to: { x: 480, y: 300, zoom: 1.15 },
      leaves: 12,
      arrives: 24,
    }),
    transition: {
      // Small enough to end short of the card's heading above the columns.
      focus: {
        ...study.shots[0].props.beats[1].transition.focus,
        on,
        radius: 168,
      },
    },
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

type NamedScene = { name: string; scene: StudyScene };
const VARIANTS: ReadonlyArray<{
  name: string;
  changes: Readonly<StudyChanges>;
}> = [
  { name: "as authored", changes: {} },
  { name: "with a moved hub", changes: _makeMovedHubChanges() },
  { name: "with longer labels", changes: { incomingInput: LONG_LABELS } },
  { name: "without checks", changes: { incomingInput: { showChecks: false } } },
];

/** Every variant at every overlap, fitted to classic. */
export const VARIANT_SCENES: ReadonlyArray<Readonly<NamedScene>> =
  VARIANTS.flatMap(({ name, changes }) => {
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

/** A patch of a theme's camera settings. */
function _makeCameraPatch(camera: object): VideoThemePatch {
  return { other: { video: { semantic: { camera } } } };
}

/** A patch that moves the area the stage leaves for the diagrams. */
export function makeInsetPatch(graphicInset: object): VideoThemePatch {
  return {
    other: { video: { semantic: { layout: { stage: { graphicInset } } } } },
  };
}

/** The study under every built-in theme, and with its diagrams moved. */
export const THEMED_SCENES: ReadonlyArray<Readonly<NamedScene>> = [
  ...["avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: `under ${themeId}`, themeId, patches: [] };
  }),
  ...[
    { top: 102 },
    { top: 0, bottom: 0 },
    { top: 260, bottom: 0 },
    { x: 340 },
    { x: 0, top: 150 },
    { x: 0, top: 400 },
  ].map((inset) => {
    return {
      name: `with a graphic inset of ${JSON.stringify(inset)}`,
      themeId: "classic",
      patches: [makeInsetPatch(inset)],
    };
  }),
  {
    name: "with deliberate cameras",
    themeId: "classic",
    patches: [_makeCameraPatch({ preset: "deliberate" })],
  },
].map(({ name, themeId, patches }) => {
  const changes = { incomingInput: LONG_LABELS };
  return { name, scene: makeStudyScene({ study, changes, themeId, patches }) };
});

/** Themes that change how fast cameras move, or every motion with them. */
const CAMERA_THEMES = [
  ...["deliberate", "gentle", "balanced", "brisk", "whip"].map((preset) => {
    return { name: `the ${preset} preset`, camera: { preset } };
  }),
  ...[0.1, 4].map((speed) => {
    return {
      name: `cameras at ${speed} speed`,
      camera: { preset: "gentle", presets: { gentle: { speed } } },
    };
  }),
  ...[0.5, 1.5].map((speed) => {
    return {
      name: `every motion at ${speed} speed`,
      camera: { presets: { brisk: { speed } } },
    };
  }),
];

/** Every camera theme at every overlap, fitted to classic. */
export function makeCameraScenes(): readonly NamedScene[] {
  return CAMERA_THEMES.flatMap(({ name, camera }) => {
    return STUDY_OVERLAPS.map(({ name: length, transition, overlap }) => {
      return {
        name: `with ${name} at ${length}`,
        scene: makeStudyScene({
          study,
          overlap,
          changes: { incomingInput: LONG_LABELS, transition },
          patches: [_makeCameraPatch(camera)],
        }),
      };
    });
  });
}

/** The circle the mapping is seen through on every frame of the overlap. */
export function listOpenings(scene: Readonly<StudyScene>): Opening[] {
  const { start, overlap } = scene;
  return listFrames({ from: start, until: start + overlap }).map((frame) => {
    return getOpening(drawScene({ scene, frame }));
  });
}

/** Every label and box of a beat's frame is inside the diagrams' area. */
export function assertWhole(
  options: Readonly<{
    scene: StudyScene;
    beatIndex: number;
    beatFrame: number;
  }>,
): void {
  const { labels, boxes } = getStagePaint(options);
  const outer = getBodyBounds(options.scene);
  assert.ok(labels.length > 0 && boxes.length > 0, "nothing is drawn");
  const marks: ReadonlyArray<Bounds & { label?: string }> = [
    ...labels,
    ...boxes,
  ];
  marks.forEach((inner) => {
    assert.ok(
      isWithin({ inner, outer }),
      `f${options.beatFrame}: ${JSON.stringify(inner)}`,
    );
  });
}

/** The whole mapping is in the frame from the end of the overlap on. */
export function assertMappingIsWhole(scene: Readonly<StudyScene>): void {
  const { overlap, plan } = scene;
  const frames = listFrames({ from: overlap, until: plan.beats[1].duration });
  frames
    .filter((frame) => {
      return frame < overlap + 3 || frame % 12 === 0;
    })
    .forEach((beatFrame) => {
      assertWhole({ scene, beatIndex: 1, beatFrame });
    });
}

/** The overlap's frames on which the circle holds one radius. */
function _listHeldFrames(scene: Readonly<StudyScene>): number[] {
  const { from, until } = scene.plan.beats[1].transition.focus!;
  const frames = listFrames({ from: 0, until: scene.overlap });
  return frames.filter((frame) => {
    const part = frame / scene.overlap;
    return part >= from && part <= until;
  });
}

/** Every label of the mapping is inside the held circle, or outside it. */
export function assertPauseCutsNoLabel(scene: Readonly<StudyScene>): void {
  const openings = listOpenings(scene);
  const held = _listHeldFrames(scene);
  assert.ok(held.length >= 4, `${held.length} frames`);
  held.forEach((beatFrame) => {
    const { radius, ...from } = openings[beatFrame];
    const { labels } = getStagePaint({ scene, beatIndex: 1, beatFrame });
    labels.forEach(({ label, ...to }) => {
      const { nearest, farthest } = getDistances({ from, to });
      assert.ok(
        nearest >= radius || farthest <= radius,
        `f${beatFrame}: ${label} from ${nearest} to ${farthest}, r ${radius}`,
      );
    });
  });
}
