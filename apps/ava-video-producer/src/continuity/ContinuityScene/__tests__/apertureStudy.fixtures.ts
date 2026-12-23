/*
 * The aperture study in every variant, overlap and theme it has to survive.
 * Import it after both kinds of test hooks.
 */
import assert from "node:assert/strict";
import { z } from "zod";
import study from "../../../../storyboards/explainers/study-aperture-detail.json";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import {
  makeStudyScene,
  STUDY_OVERLAPS,
} from "./bodyTransitionStudies.fixtures";
import { drawScene, getOpening } from "./drawnStudyScene.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type {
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
}: StudyScene): z.infer<typeof networkInputSchema>["nodes"] {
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

type NamedScene = Readonly<{ name: string; scene: StudyScene }>;
const VARIANTS: ReadonlyArray<{ name: string; changes: StudyChanges }> = [
  { name: "as authored", changes: {} },
  { name: "with a moved hub", changes: _makeMovedHubChanges() },
  { name: "with longer labels", changes: { incomingInput: LONG_LABELS } },
  { name: "without checks", changes: { incomingInput: { showChecks: false } } },
];

/** Every variant at every overlap, fitted to classic. */
export const VARIANT_SCENES: readonly NamedScene[] = VARIANTS.flatMap(
  ({ name, changes }) => {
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
  },
);

/** A patch that moves the area the stage leaves for the diagrams. */
export function makeInsetPatch(graphicInset: object): VideoThemePatch {
  return {
    other: { video: { semantic: { layout: { stage: { graphicInset } } } } },
  };
}

/** The study under every built-in theme, and with its diagrams moved. */
export const THEMED_SCENES: readonly NamedScene[] = [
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
].map(({ name, themeId, patches }) => {
  const changes = { incomingInput: LONG_LABELS };
  return { name, scene: makeStudyScene({ study, changes, themeId, patches }) };
});

/** The circle the mapping is seen through on every frame of the overlap. */
export function listOpenings(scene: StudyScene): Opening[] {
  const { start, overlap } = scene;
  return listFrames({ from: start, until: start + overlap }).map((frame) => {
    return getOpening(drawScene({ scene, frame }));
  });
}
