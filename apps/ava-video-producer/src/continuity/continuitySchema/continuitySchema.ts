import { prop } from "@avandar/utils";
import { z } from "zod";
import { cameraTrackSchema } from "../../motion-components/CameraTrack/CameraTrack";
import { getOverlayTimings } from "../../motion-components/getOverlayTimings";
import { SCENE_TRANSITION_KINDS } from "../../motion-components/getSceneTransitionStyle";
import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { stockRequestSchema } from "../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { objectFlightSchema } from "../camera/objectFlight/objectFlight";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import { getOutlineExitDelay } from "../ContinuityToken/getOutlineExitDelay";
import { validateBeatToken } from "../ContinuityToken/validateBeatToken";
import { apertureFocusSchema, wipeBandSchema } from "./bodyTransitionSchemas";
import { stockClockSchema } from "./stockClockSchema";
import { validateBeatCamera } from "./validateBeatCamera";
import { validateBeatClock } from "./validateBeatClock";
import { validateBeatDiagrams } from "./validateBeatDiagrams";
import { validateBeatProduct } from "./validateBeatProduct";
import { validateBeatTitle } from "./validateBeatTitle";
import { validateBeatTransition } from "./validateBeatTransition";
import { validateBodyTransition } from "./validateBodyTransition";

const frame = z.number().int().nonnegative();
const copy = z.string().trim().min(1).max(120);
/** Native product fixture segments available to continuity compositions. */
export const productSegmentSchema = z
  .strictObject({
    feature: z.enum([
      "import",
      "explorer",
      "dashboards",
      "cases",
      "map",
      "ontology",
      "attribute-mapping",
    ]),
    mode: z.enum(["full", "filter", "query", "chart"]).default("full"),
    fromFrame: frame.default(0),
    toFrame: frame.max(799),
    leadIn: frame.default(30),
    /**
     * Explorer only. Play input the way the product does: a dataset enters the
     * SQL editor in one step, and the pointer drops the hand once its click
     * removes the control. Omitted, the dataset ID is typed out and the hand
     * stays.
     */
    nativeInput: z.boolean().optional(),
  })
  .superRefine((segment, context) => {
    const horizons = {
      import: 660,
      explorer: 800,
      dashboards: 720,
      cases: 660,
      map: 720,
      ontology: 600,
      "attribute-mapping": 660,
    };
    const horizon =
      segment.feature === "explorer" && segment.mode !== "full"
        ? { filter: 300, query: 330, chart: 230 }[segment.mode]
        : horizons[segment.feature];
    if (segment.nativeInput !== undefined && segment.feature !== "explorer") {
      context.addIssue({
        code: "custom",
        message: "Only an explorer segment has native input",
      });
    }
    if (segment.toFrame >= horizon) {
      context.addIssue({
        code: "custom",
        message: "Segment exceeds the authored product horizon",
      });
    }
    if (segment.toFrame <= segment.fromFrame) {
      context.addIssue({
        code: "custom",
        message: "Product segment must move forward",
      });
    }
    if (segment.mode !== "full" && segment.feature !== "explorer") {
      context.addIssue({
        code: "custom",
        message: "Only Explorer has partial modes",
      });
    }
  });
/**
 * Geometry in the validated 1600 by 840 stage, measured or authored explicitly.
 */
export const anchorSchema = z
  .strictObject({
    x: z.number().min(0).max(1600),
    y: z.number().min(0).max(840),
    width: z.number().positive().max(1600),
    height: z.number().positive().max(840),
  })
  .refine((box) => {
    return box.x + box.width <= 1600 && box.y + box.height <= 840;
  }, "Anchor must fit the stage");
/** Frame-authored notation attached to a measured native product rectangle. */
export const productAnnotationSchema = z
  .strictObject({
    at: frame,
    until: frame,
    kind: z.enum(["box", "circle", "underline", "highlight", "bracket"]),
    target: anchorSchema,
    seed: z.number().int().nonnegative().default(7),
  })
  .refine((cue) => {
    return cue.until > cue.at + 36;
  }, "Notation needs a reading hold");
const annotations = z.array(productAnnotationSchema).max(12).optional();
const overlay = z
  .strictObject({
    at: frame,
    until: frame,
    target: anchorSchema,
    motion: MotionSettings.motionOptionsSchema.optional(),
    entryFrames: frame.min(1).max(300).optional(),
    exitFrames: frame.min(1).max(300).optional(),
    fadeFrames: frame.min(1).max(300).optional(),
  })
  .refine((cue) => {
    try {
      getOverlayTimings({ cue });
      return true;
    } catch {
      return false;
    }
  }, "Overlay needs travel and a reading hold");
const transition = z.strictObject({
  kind: z.enum(SCENE_TRANSITION_KINDS),
  frames: frame.max(300),
  motion: MotionSettings.motionOptionsSchema.optional(),
  origin: z
    .strictObject({
      x: z.number().min(0).max(1600),
      y: z.number().min(0).max(840),
    })
    .optional(),
  /**
   * Stage bounds a morph opens on, measured around the matching content in the
   * incoming scene. That content is then the first thing the morph uncovers,
   * even when a theme moves the outgoing object. Leave it out to open on the
   * outgoing object's bounds.
   */
  opensOn: anchorSchema.optional(),
  /**
   * Set it to "body" to move only the diagrams. This beat's title then stands
   * still above the transition, whole on every frame, so the previous beat has
   * to clear its own title. Leave it out to move the title with its diagram.
   */
  scope: z.literal("body").optional(),
  /**
   * The part of the overlap after which this beat's title starts to appear.
   * Set it to leave a moment between the previous title and this one. A part
   * rather than a frame, so the title keeps its place in a longer or slowed
   * overlap. Leave it out for a title that appears with its beat.
   */
  titleFrom: z.number().min(0).lt(1).optional(),
  /** Wipes only. Leave it out for a bare edge. */
  band: wipeBandSchema.optional(),
  /** Apertures only. Leave it out to open without a pause. */
  focus: apertureFocusSchema.optional(),
});
const stockBeatSchema = z.strictObject({
  kind: z.literal("stock"),
  request: stockRequestSchema,
  settleFrame: frame.min(120).max(165).default(150),
  clock: stockClockSchema.optional(),
  camera: cameraTrackSchema.optional(),
  cameraOptions: MotionSettings.motionOptionsSchema.optional(),
  flight: objectFlightSchema.optional(),
});
const product = z.strictObject({
  kind: z.literal("product"),
  segment: productSegmentSchema,
  annotations,
});
const compositeBeatSchema = z.strictObject({
  kind: z.literal("composite"),
  segment: productSegmentSchema,
  diagrams: z
    .array(
      z.strictObject({
        at: frame,
        request: stockRequestSchema,
        label: copy,
        overlay,
        detail: z
          .strictObject({
            x: z.number().min(0),
            y: z.number().min(0),
            width: z.number().min(180),
            height: z.number().min(120),
          })
          .refine((rect) => {
            return rect.x + rect.width <= 960 && rect.y + rect.height <= 600;
          }, "Diagram detail must fit the stock stage")
          .optional(),
      }),
    )
    .min(1)
    .max(4),
  annotations,
  cropX: z.number().min(0).max(600).default(240),
  signalAt: frame,
  source: anchorSchema,
  effect: z.enum(["signal", "bracket", "focus"]),
});
const thesis = z.strictObject({
  kind: z.literal("thesis"),
  lines: z.array(copy).min(2).max(4),
  emphasis: copy,
});
/**
 * The object a beat shares with its neighbours. The optional frame counts time
 * it against its beat and overlaps rather than the film, so they keep their
 * meaning when a theme or a longer transition moves the beats. Leave them out
 * for the shared fade clocks.
 */
const tokenSchema = z.strictObject({
  label: z.string().min(1).max(44),
  anchor: anchorSchema,
  /**
   * Set it on a stock beat to author `anchor` in the diagram's own 960 by 600
   * units instead of stage pixels. The object then follows the beat's camera
   * and the theme's layout, so it stays on the same artwork when a theme
   * limits the zoom or moves the diagram, or camera motion is off. Leave it
   * out for bounds that are fixed on the stage.
   */
  followsCamera: z.boolean().optional(),
  appearance: z.enum(["label", "outline"]).default("label"),
  /**
   * Frames before the outgoing overlap at which the object starts to appear.
   * It then stays until the overlap carries it into the next beat.
   */
  appearBefore: frame.min(1).optional(),
  /**
   * Beat frame from which the label is no longer drawn, in this beat or in the
   * next ones that carry the object. Zero never draws it, for an object
   * recognized by its outline alone.
   */
  labelFadeOutBy: frame.optional(),
  /**
   * Beat frame from which the outline is no longer drawn, in this beat or in
   * the next ones that carry the object. Set it after the overlap and before
   * the next action in the product, so the outline never surrounds a changed
   * control. Count it at normal speed: when a slower speed stretches the
   * overlap, the outline's exit and the beat's product content both start
   * later by the added frames, which keeps that order.
   */
  outlineClearBy: frame.min(1).optional(),
});
/** A complete beat, including its continuity object and narrative heading. */
export const continuityBeatSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  duration: frame.min(60).max(1800),
  title: copy,
  subtitle: copy,
  /**
   * Frames between the title's last visible frame and the outgoing overlap.
   * Set it when the next beat paints over the title area, for example a morph
   * that opens onto the product. Zero clears the title on the overlap's first
   * frame. Leave it out to keep the title until the beat ends.
   */
  titleClearBefore: frame.optional(),
  transition,
  content: z.discriminatedUnion("kind", [
    stockBeatSchema,
    product,
    compositeBeatSchema,
    thesis,
  ]),
  token: tokenSchema.optional(),
});
/** Why a continuity plan cannot set its own palette or sketch. */
const THEMED_FIELD_MESSAGE =
  "Colours and sketch roughness come from the video theme. Set them in the theme's overrides for this composition (themes/<theme>.theme.json, overrides.<composition id>).";
type ParsedContinuityBeat = z.infer<typeof continuityBeatSchema>;
/**
 * The beat with only the frames its product content has to finish in, because
 * content that waits for a slowed overlap starts later. An unusable speed is
 * left for the timeline check to report.
 */
function _getContentBeat(beat: ParsedContinuityBeat): ParsedContinuityBeat {
  try {
    return { ...beat, duration: beat.duration - getOutlineExitDelay(beat) };
  } catch {
    return beat;
  }
}
/** Check what depends on where a theme's overlaps put the beats. */
function _validateBeatTimeline({
  beats,
  issue,
}: Readonly<{
  beats: readonly ParsedContinuityBeat[];
  issue: (message: string) => void;
}>): void {
  try {
    const timeline = ContinuityTimeline.getContinuityTimeline([...beats]);
    beats.forEach((beat, index) => {
      const { start, end } = timeline[index];
      const presentation = {
        beat,
        previousBeat: beats[index - 1],
        departsAt: (timeline[index + 1]?.start ?? end) - start,
        issue,
      };
      validateBeatTitle(presentation);
      validateBeatToken(presentation);
      validateBodyTransition({
        ...presentation,
        previousDepartsAt: start - (timeline[index - 1]?.start ?? 0),
      });
    });
  } catch {
    issue("Transition overlap consumes a beat");
  }
}
function _validateContinuityPlan(
  plan: Readonly<{ beats: readonly ParsedContinuityBeat[] }>,
  context: z.RefinementCtx,
): void {
  const issue = (message: string) => {
    return context.addIssue({ code: "custom", message });
  };
  if (new Set(plan.beats.map(prop("id"))).size !== plan.beats.length) {
    issue("Beat IDs must be unique");
  }
  if (plan.beats[0].transition.frames !== 0) {
    issue("The first beat has no incoming overlap");
  }
  _validateBeatTimeline({ beats: plan.beats, issue });
  plan.beats.forEach((beat, index) => {
    const contentBeat = _getContentBeat(beat);
    if (beat.transition.opensOn && beat.transition.kind !== "morph") {
      issue("Only a morph opens on authored bounds");
    }
    validateBeatCamera({ beat, issue });
    validateBeatClock({ beat, issue });
    validateBeatProduct({ beat: contentBeat, issue });
    validateBeatTransition({
      beat,
      issue,
      previousBeat: plan.beats[index - 1],
    });
    validateBeatDiagrams({ beat: contentBeat, issue });
  });
}
const continuityBaseSchema = z.strictObject({
  title: copy,
  category: z.enum([
    "motion-motion",
    "motion-product",
    "product-motion",
    "composite",
  ]),
  evidence: copy,
  accent: z.never({ error: THEMED_FIELD_MESSAGE }).optional(),
  background: z.never({ error: THEMED_FIELD_MESSAGE }).optional(),
  cameraMotion: z.boolean().default(true),
  motionBlur: z.boolean().default(true),
  annotations: z.boolean().default(true),
  annotationRoughness: z.never({ error: THEMED_FIELD_MESSAGE }).optional(),
  boxRoughness: z.never({ error: THEMED_FIELD_MESSAGE }).optional(),
  /**
   * Stage bounds reserved for the evidence and title badges. Measure an area
   * that holds no native control, product copy or diagram in any beat. Leave
   * it out for the shared row along the bottom of the stage.
   */
  evidenceRail: anchorSchema.optional(),
  beats: z.array(continuityBeatSchema).min(2).max(12),
});
/**
 * Strict film-use grammar shared by long explainers and isolated atlas studies.
 */
export const continuitySchema = continuityBaseSchema.superRefine(
  _validateContinuityPlan,
);
/** Validated composition input. */
export type ContinuityPlan = z.infer<typeof continuitySchema>;
/** One validated beat. */
export type ContinuityBeat = ContinuityPlan["beats"][number];
/** Product fixture segment. */
export type ProductSegment = z.infer<typeof productSegmentSchema>;
/** Measured or authored rectangular target. */
export type ContinuityAnchor = z.infer<typeof anchorSchema>;
/** A deterministic rough-notation cue on the native product stage. */
export type ProductAnnotation = z.infer<typeof productAnnotationSchema>;
