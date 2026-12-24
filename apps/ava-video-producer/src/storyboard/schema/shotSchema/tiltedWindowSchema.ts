import { z } from "zod";
import {
  assetPathSchema,
  detail,
  frame,
  label,
  positiveFrames,
  text,
  unit,
} from "../primitives";

/** An entrance may be up to a second on its way when its shot opens. */
const entranceStart = z.number().int().min(-30);

const region = {
  x: unit,
  y: unit,
  width: z.number().positive().max(1),
  height: z.number().positive().max(1),
};

const windowSource = {
  kind: z.enum(["image", "video"]),
  src: assetPathSchema,
  trimBefore: frame.optional(),
  fit: z.enum(["contain", "cover"]).optional(),
  objectPosition: z.strictObject({ x: unit, y: unit }).optional(),
  scrollSteps: z
    .array(z.strictObject({ atFrame: frame, offset: unit }))
    .max(12)
    .optional(),
  aspectRatio: z.number().min(0.1).max(10).optional(),
  region: z.strictObject(region).optional(),
  highlight: z.strictObject({ ...region, atFrame: frame }).optional(),
};

const raceColumn = z.strictObject({
  label,
  window: z.strictObject(windowSource),
  counter: z.strictObject({
    from: z.number().finite().optional(),
    to: z.number().finite(),
    precision: z.number().int().min(0).max(3).optional(),
    unit: z.string().max(6).optional(),
    startFrame: frame,
    endFrame: positiveFrames,
  }),
  stat: label.optional(),
});

/** Tilted-window shot fields used by `shotSchema`. */
export const tiltedWindowSchema = z.strictObject({
  headlines: z
    .array(
      z.strictObject({
        atFrame: frame,
        lines: z.array(text.max(40)).min(1).max(3),
        subtitle: text.max(60).optional(),
        settled: z.boolean().optional(),
        until: positiveFrames.optional(),
      }),
    )
    .max(6)
    .optional(),
  chapter: text.max(20).optional(),
  layout: z.enum(["single", "pair"]).optional(),
  windows: z
    .array(
      z.strictObject({
        ...windowSource,
        atFrame: frame.optional(),
        swap: z.enum(["slide", "cut"]).optional(),
      }),
    )
    .min(1)
    .max(12)
    .optional(),
  pair: z.tuple([raceColumn, raceColumn]).optional(),
  showPairMetrics: z.boolean().optional(),
  badge: label.optional(),
  enter: z
    .discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("whip"),
        atFrame: frame.optional(),
        durationInFrames: positiveFrames.max(60).optional(),
        reveal: z
          .strictObject({
            columns: z.number().int().min(2).max(12).optional(),
            durationInFrames: positiveFrames.max(30),
          })
          .optional(),
      }),
      z.strictObject({
        kind: z.literal("from-sides"),
        atFrame: entranceStart.optional(),
        durationInFrames: positiveFrames.max(60).optional(),
        labelsAtFrame: frame.optional(),
        bounded: z.boolean().optional(),
      }),
      z.strictObject({
        kind: z.literal("flip-split"),
        atFrame: frame.optional(),
        durationInFrames: positiveFrames.max(60).optional(),
        split: z
          .strictObject({
            atFrame: frame,
            durationInFrames: positiveFrames.max(60).optional(),
          })
          .optional(),
        ease: z.enum(["word", "inOut"]).optional(),
        labelsAtFrame: frame.optional(),
      }),
      z.strictObject({
        kind: z.literal("none"),
        atFrame: frame.optional(),
      }),
      z.strictObject({
        kind: z.literal("pull-back"),
        atFrame: frame,
        durationInFrames: positiveFrames.max(60).optional(),
        ease: z.enum(["word", "inOut"]).optional(),
      }),
    ])
    .optional(),
  windowBox: z.enum(["default", "tall"]).optional(),
  exit: z
    .strictObject({
      kind: z.literal("whip-left"),
      atFrame: frame,
      durationInFrames: positiveFrames.max(30).optional(),
    })
    .optional(),
  camera: z
    .array(
      z.strictObject({
        at: frame,
        x: unit,
        y: unit,
        zoom: z.number().min(1).max(3),
        ease: z.enum(["glide", "push", "whip"]).optional(),
      }),
    )
    .min(2)
    .max(16)
    .optional(),
  secondary: z
    .strictObject({
      ...windowSource,
      box: z.strictObject(region),
      atFrame: frame,
      bounded: z.boolean().optional(),
    })
    .optional(),
  chrome: z.enum(["titlebar", "none"]).optional(),
  footnote: detail.optional(),
});
