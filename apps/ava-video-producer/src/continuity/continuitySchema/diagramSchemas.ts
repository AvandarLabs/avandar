import { z } from "zod";
import { getOverlayTimings } from "../../motion-components/getOverlayTimings";
import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { stockRequestSchema } from "../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import { getStillFades } from "../OverlayMotion/getStillFades";
import { stockClockSchema } from "./stockClockSchema";
import type { OverlayCue } from "../../motion-components/getOverlayTimings";

const frame = z.number().int().nonnegative();
/** The fewest frames a still picture stands complete between its fades. */
const STILL_HOLD = 12;
/** The stock frame a diagram's reveal plays to. */
const SETTLE_FRAME = 150;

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

const overlaySchema = z.strictObject({
  at: frame,
  until: frame,
  target: anchorSchema,
  motion: MotionSettings.motionOptionsSchema.optional(),
  entryFrames: frame.min(1).max(300).optional(),
  exitFrames: frame.min(1).max(300).optional(),
  fadeFrames: frame.min(1).max(300).optional(),
});

const diagramShape = z.strictObject({
  at: frame,
  request: stockRequestSchema,
  label: z.string().trim().min(1).max(120),
  overlay: overlaySchema,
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
  /**
   * Set it to "still" for a picture that stands in its place from its first
   * frame to its last and only fades, on a card of its own that holds the label
   * above the picture and fills `overlay.target`. Use it beside controls that a
   * traveling picture would cross. `overlay.entryFrames` and
   * `overlay.exitFrames` are then the frames on which it is only partly there,
   * and `overlay.motion` has no effect. Leave it out for a picture that travels
   * out of its source and back.
   */
  pose: z.literal("still").optional(),
  /**
   * When the picture plays, counted from this diagram's `at`. For example,
   * `holdFrame` 150 with `releaseAt` 0 shows the finished picture throughout.
   * Leave it out for a picture that plays as it arrives.
   */
  clock: stockClockSchema.optional(),
  /**
   * The measured rectangle this diagram marks, or null for a picture that marks
   * nothing. Leave it out to mark the beat's shared `source`.
   */
  source: anchorSchema.nullable().optional(),
  /**
   * The beat frame from which the source is marked, for a mark that comes
   * before its picture. Leave it out to mark the source with the picture.
   */
  focusAt: frame.optional(),
});

function _hasTravelHold(cue: OverlayCue): boolean {
  try {
    getOverlayTimings({ cue });
    return true;
  } catch {
    return false;
  }
}

type Diagram = z.infer<typeof diagramShape>;
type Check = { isBroken: boolean; path: string[]; message: string };

function _checkTimes({ overlay, pose }: Readonly<Diagram>): Check[] {
  const { entry, exit } = getStillFades(overlay);
  const isStill = pose === "still";
  return [
    {
      isBroken: !isStill && !_hasTravelHold(overlay),
      path: ["overlay"],
      message: "Overlay needs travel and a reading hold",
    },
    {
      isBroken:
        isStill && overlay.until - overlay.at < entry + exit + STILL_HOLD,
      path: ["overlay"],
      message: `A still picture needs both fades and a hold of ${STILL_HOLD} frames`,
    },
    {
      isBroken: isStill && overlay.fadeFrames !== undefined,
      path: ["overlay", "fadeFrames"],
      message: "A still picture fades over entryFrames and exitFrames",
    },
  ];
}

function _checkMark({ overlay, source, focusAt }: Readonly<Diagram>): Check[] {
  return [
    {
      isBroken: focusAt !== undefined && source === null,
      path: ["focusAt"],
      message: "A diagram without a source has nothing to mark",
    },
    {
      isBroken: focusAt !== undefined && focusAt >= overlay.at,
      path: ["focusAt"],
      message: "A mark with its own frame starts before its picture",
    },
  ];
}

function _checkClock({ at, overlay, clock }: Readonly<Diagram>): Check[] {
  if (!clock) {
    return [];
  }
  const settledAt =
    at +
    ContinuityTimeline.getStockSettleFrame({
      settleFrame: SETTLE_FRAME,
      clock,
    });
  return [
    {
      isBroken: clock.holdFrame > SETTLE_FRAME,
      path: ["clock"],
      message: "A diagram cannot be held past its settled frame",
    },
    {
      isBroken: settledAt > overlay.until,
      path: ["clock"],
      message: "A held diagram must settle while it is on the stage",
    },
  ];
}

/**
 * One explanatory picture of a composite beat: what it draws, where it stands,
 * and what it marks in the product. Beats author one to four of them.
 */
export const diagramSchema = diagramShape.superRefine((diagram, context) => {
  [
    ..._checkTimes(diagram),
    ..._checkMark(diagram),
    ..._checkClock(diagram),
  ].forEach(({ isBroken, path, message }) => {
    if (isBroken) {
      context.addIssue({ code: "custom", path, message });
    }
  });
});
