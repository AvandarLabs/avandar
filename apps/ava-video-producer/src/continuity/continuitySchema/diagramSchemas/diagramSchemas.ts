import { z } from "zod";
import { getOverlayTimings } from "../../../motion-components/getOverlayTimings";
import { MotionSettings } from "../../../motion-components/MotionSettings/MotionSettings";
import { stockRequestSchema } from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { getResultTextFromRequest } from "../../ContinuityDiagramLane/ResultTile/getResultTextFromRequest/getResultTextFromRequest";
import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import { getStillFades } from "../../OverlayMotion/getStillFades";
import { stockClockSchema } from "../stockClockSchema/stockClockSchema";
import type { OverlayCue } from "../../../motion-components/getOverlayTimings";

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

type Anchor = z.infer<typeof anchorSchema>;

const overlaySchema = z.strictObject({
  at: frame,
  until: frame,
  target: anchorSchema,
  motion: MotionSettings.motionOptionsSchema.optional(),
  entryFrames: frame.min(1).max(300).optional(),
  exitFrames: frame.min(1).max(300).optional(),
  fadeFrames: frame.min(1).max(300).optional(),
});

/** The line of a signal, from the diagram's source to a port on its card. */
const connectorSchema = z.strictObject({
  /**
   * The port's rectangle on the stage, on the left or right edge of the card.
   * The line passes the interface on that side.
   */
  to: anchorSchema,
  /** The beat frame on which the line leaves the source. */
  at: frame,
  /** The beat frame on which its tip reaches the port. */
  by: frame,
});

/** The tile that says what a picture's calculation comes to. */
const resultSchema = z.strictObject({
  /**
   * The words before the amount, for example "Total:". The amount and its unit
   * follow from the picture's own data, so the words hold no number.
   */
  words: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^\D*$/, "The amount is calculated from the picture's data"),
  /** The tile's rectangle on the stage, beside the card. */
  tile: anchorSchema.refine(({ width, height }) => {
    return width >= 200 && height >= 48;
  }, "A result needs a tile of at least 200 by 48"),
  /** The beat frame on which the tile is filled. It stands empty before. */
  at: frame,
});

const diagramShape = z.strictObject({
  at: frame,
  request: stockRequestSchema,
  label: z.string().trim().min(1).max(120),
  /**
   * Set it to "left" for a label beside a still picture instead of above it, on
   * a card too low to hold both on top of each other.
   */
  labelSide: z.literal("left").optional(),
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
  /**
   * A line that grows from the source to a port on the still picture's card,
   * for a beat whose `effect` is "signal". It leaves the source sideways and
   * turns to the port, so it stays out of what stands below or above the
   * source. Leave it out for a line that fades in along its whole way.
   */
  connector: connectorSchema.optional(),
  /**
   * The beat frame on which the picture shows on its card, which stands empty
   * before, for a picture that answers a signal. Leave it out for a picture
   * that comes with its card.
   */
  payloadAt: frame.optional(),
  /** Only for a preset that calculates one amount, such as a sum. */
  result: resultSchema.optional(),
});

type Diagram = z.infer<typeof diagramShape>;

function _hasTravelHold(cue: OverlayCue): boolean {
  try {
    getOverlayTimings({ cue });
    return true;
  } catch {
    return false;
  }
}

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

function _checkClock({
  at,
  overlay,
  clock,
  result,
}: Readonly<Diagram>): Check[] {
  if (!clock) {
    return [];
  }
  const settledAt =
    at +
    ContinuityTimeline.getStockSettleFrame({
      settleFrame: SETTLE_FRAME,
      clock,
    });
  // The picture is not drawn on `until`, and its result shows settled inputs.
  const lastFrame = result ? result.at : overlay.until - 1;
  return [
    {
      isBroken: clock.holdFrame > SETTLE_FRAME,
      path: ["clock"],
      message: "A diagram cannot be held past its settled frame",
    },
    {
      isBroken: settledAt > lastFrame,
      path: ["clock"],
      message: "A held diagram must settle while it is on the stage",
    },
  ];
}

/** Whether two rectangles share any area. */
function _isOver({ rect, other }: Record<"rect" | "other", Anchor>): boolean {
  return (
    rect.x < other.x + other.width &&
    other.x < rect.x + rect.width &&
    rect.y < other.y + other.height &&
    other.y < rect.y + rect.height
  );
}

/** Whether a port stands across the left or right edge of its card. */
function _isOnSide({ port, card }: Record<"port" | "card", Anchor>): boolean {
  const right = port.x + port.width;
  return (
    port.y >= card.y &&
    port.y + port.height <= card.y + card.height &&
    [card.x, card.x + card.width].some((edge) => {
      return port.x < edge && edge < right;
    })
  );
}

/** When a still picture's card stands complete, and when a signal is there. */
function _getAnswerFrames({ overlay, connector }: Readonly<Diagram>): {
  ready: number;
  arrival: number;
} {
  const ready = overlay.at + getStillFades(overlay).entry;
  return { ready, arrival: connector?.by ?? ready };
}

/** Checks which diagrams take the parts of a signal and its answer. */
function _checkStillParts({
  pose,
  labelSide,
  connector,
  payloadAt,
  result,
}: Readonly<Diagram>): Check[] {
  const parts = { labelSide, connector, payloadAt, result };
  return Object.entries(parts).map(([name, part]) => {
    return {
      isBroken: part !== undefined && pose !== "still",
      path: [name],
      message: "Only a still picture can have it",
    };
  });
}

/** Checks the way of a signal from its source to its port. */
function _checkConnector(diagram: Readonly<Diagram>): Check[] {
  const { overlay, source, connector } = diagram;
  if (!connector) {
    return [];
  }
  const { ready } = _getAnswerFrames(diagram);
  return [
    {
      isBroken: source === null,
      path: ["connector"],
      message: "A diagram without a source sends no signal",
    },
    {
      isBroken: !_isOnSide({ port: connector.to, card: overlay.target }),
      path: ["connector", "to"],
      message: "A port stands across the left or right edge of its card",
    },
    {
      isBroken: connector.at < ready,
      path: ["connector", "at"],
      message: "A signal leaves once its picture's card stands",
    },
    {
      isBroken: connector.by <= connector.at,
      path: ["connector", "by"],
      message: "A signal needs time to reach its port",
    },
  ];
}

/** Checks that a picture answers its signal, and its result comes after. */
function _checkAnswer(diagram: Readonly<Diagram>): Check[] {
  const { overlay, payloadAt, result } = diagram;
  const { ready, arrival } = _getAnswerFrames(diagram);
  const lastCue = result?.at ?? payloadAt ?? arrival;
  const leavesAt = overlay.until - getStillFades(overlay).exit;
  return [
    {
      isBroken: payloadAt !== undefined && payloadAt < arrival,
      path: ["payloadAt"],
      message: "A picture answers once its card stands and the signal arrived",
    },
    {
      isBroken: result !== undefined && result.at <= (payloadAt ?? arrival),
      path: ["result", "at"],
      message: "A result comes after what it is calculated from",
    },
    {
      isBroken: lastCue > ready && lastCue + STILL_HOLD > leavesAt,
      path: ["overlay", "until"],
      message: `The finished picture needs a hold of ${STILL_HOLD} frames`,
    },
  ];
}

/** Checks that a result has something to say, and a place of its own. */
function _checkResult({
  overlay,
  request,
  result,
}: Readonly<Diagram>): Check[] {
  return result
    ? [
        {
          isBroken: getResultTextFromRequest(request) === undefined,
          path: ["result"],
          message: "This picture calculates no result",
        },
        {
          isBroken: _isOver({ rect: result.tile, other: overlay.target }),
          path: ["result", "tile"],
          message: "A result stands beside its picture's card",
        },
      ]
    : [];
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
    ..._checkStillParts(diagram),
    ..._checkConnector(diagram),
    ..._checkAnswer(diagram),
    ..._checkResult(diagram),
  ].forEach(({ isBroken, path, message }) => {
    if (isBroken) {
      context.addIssue({ code: "custom", path, message });
    }
  });
});
