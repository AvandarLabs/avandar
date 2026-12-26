import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getTransferScheduleFromMotion } from "./getTransferScheduleFromMotion";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type {
  TransferSchedule,
  TransferSpan,
} from "./getTransferScheduleFromMotion";
import type { Input } from "./PortableWorkTransfer.schema";

type Point = { x: number; y: number };

/** One artifact's copy: where it is and how far it has come. */
type TransferCopy = Point & {
  artifact: Input["artifacts"][number];
  /** From the original at 0 into the folio at 1. */
  packing: number;
  /** From the folio at 0 onto the Tool B stack at 1. */
  unloading: number;
};

/** The hand, with the artifact it holds while it moves a copy. */
type TransferHand = Point & { contactId: string | undefined };

/** Everything one frame of the transfer draws from. */
export type TransferScene = {
  schedule: TransferSchedule;
  folioX: number;
  /** How much of the folio its cover hides, from 0 to 1. */
  coverage: number;
  copies: TransferCopy[];
  hand: TransferHand;
  owner: Point;
};

/** What every part of the scene is sampled from. */
type SampleOptions = {
  frame: number;
  input: Input;
  easing: VideoMotion["travel"]["easing"];
  schedule: TransferSchedule;
  folioX: number;
};

/** One stretch of the hand's work, from where it starts to where it ends. */
type HandStep = Pick<SampleOptions, "frame" | "easing"> &
  Readonly<{ span: TransferSpan }>;

type WorkingHandOptions = HandStep &
  Readonly<{
    copies: readonly TransferCopy[];
    fromX: number;
    toX: number;
    start: Point;
  }>;

type ReturningHandOptions = HandStep &
  Readonly<{ lastGrip: Point; handle: Point }>;

/** Share of each copy's turn that the hand takes to reach it. */
const REACH_SHARE = 0.3;
/** The owner stands in the gutter just left of the folio. */
const OWNER = { offsetX: -5, y: 160 };
const { card, folio, originalX, row, stackX } = TRANSFER_LAYOUT;

function _getRowY(index: number): number {
  return row.top + index * row.pitch;
}

/** The middle of a card's top edge, where the hand holds it. */
function _getGrip({ x, index }: Readonly<{ x: number; index: number }>): Point {
  return { x: x + card.width / 2, y: _getRowY(index) };
}

function _getHandle(folioX: number): Point {
  return { x: folioX + folio.width / 2, y: folio.top - 3 };
}

function _mixPoints({
  t,
  from,
  to,
}: Readonly<{ t: number; from: Point; to: Point }>): Point {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}

/** One copy's equal share of a step: the hand reaches, then the copy moves. */
function _getTurn({
  span,
  index,
  numTurns,
}: Readonly<{ span: TransferSpan; index: number; numTurns: number }>): {
  reach: TransferSpan;
  move: TransferSpan;
} {
  const length = (span.to - span.from) / numTurns;
  const from = span.from + index * length;
  // Written so the last turn ends on the step's own last frame.
  const to = span.to - (numTurns - 1 - index) * length;
  const grip = from + length * REACH_SHARE;
  return { reach: { from, to: grip }, move: { from: grip, to } };
}

function _getCopies({
  frame,
  input,
  easing,
  schedule,
  folioX,
}: Readonly<SampleOptions>): TransferCopy[] {
  const numArtifacts = input.artifacts.length;
  const loadedX = folioX + folio.padding;
  return input.artifacts.map((artifact, index) => {
    const packing = getForwardProgress({
      ..._getTurn({ span: schedule.pack, index, numTurns: numArtifacts }).move,
      frame,
      easing,
    });
    const unloading =
      input.transferState === "accepted"
        ? getForwardProgress({
            ..._getTurn({
              span: schedule.unload,
              index,
              numTurns: numArtifacts,
            }).move,
            frame,
            easing,
          })
        : 0;
    const packedX = Motion.mix({ t: packing, from: originalX, to: loadedX });
    return {
      artifact,
      x: Motion.mix({ t: unloading, from: packedX, to: stackX }),
      y: _getRowY(index),
      packing,
      unloading,
    };
  });
}

/**
 * The hand while it moves the copies of one step, one after another. It holds
 * a copy up to and on the frame the copy lands, and reaches for the next one
 * from there.
 */
function _getWorkingHand({
  frame,
  easing,
  span,
  copies,
  fromX,
  toX,
  start,
}: WorkingHandOptions): TransferHand {
  const numCopies = copies.length;
  const turns = copies.map((_, turnIndex) => {
    return _getTurn({ span, index: turnIndex, numTurns: numCopies });
  });
  const index = turns.findIndex(({ move }) => {
    return frame <= move.to;
  });
  const { reach, move } = turns[index];
  if (frame >= move.from) {
    const { x, artifact } = copies[index];
    return { ..._getGrip({ x, index }), contactId: artifact.id };
  }
  return {
    ..._mixPoints({
      t: getForwardProgress({ ...reach, frame, easing }),
      from: index === 0 ? start : _getGrip({ x: toX, index: index - 1 }),
      to: _getGrip({ x: fromX, index }),
    }),
    contactId: undefined,
  };
}

/** The hand on its way from the last copy it moved back to the handle. */
function _getReturningHand({
  frame,
  easing,
  span,
  lastGrip,
  handle,
}: ReturningHandOptions): TransferHand {
  const t = getForwardProgress({ ...span, frame, easing });
  return {
    ..._mixPoints({ t, from: lastGrip, to: handle }),
    contactId: undefined,
  };
}

function _getHand({
  frame,
  input,
  easing,
  schedule,
  copies,
  folioX,
}: Readonly<
  SampleOptions & Readonly<{ copies: readonly TransferCopy[] }>
>): TransferHand {
  const { pack, close, unload, release } = schedule;
  const handle = _getHandle(folioX);
  const loadedX = folioX + folio.padding;
  const lastIndex = copies.length - 1;
  if (frame < pack.from) {
    return { ...handle, contactId: undefined };
  }
  if (frame <= pack.to) {
    const step = { span: pack, copies, fromX: originalX, toX: loadedX };
    return _getWorkingHand({ ...step, frame, easing, start: handle });
  }
  if (input.transferState !== "accepted" || frame < unload.from) {
    const lastGrip = _getGrip({ x: loadedX, index: lastIndex });
    return _getReturningHand({ frame, easing, span: close, lastGrip, handle });
  }
  if (frame <= unload.to) {
    const step = { span: unload, copies, fromX: loadedX, toX: stackX };
    return _getWorkingHand({ ...step, frame, easing, start: handle });
  }
  const lastGrip = _getGrip({ x: stackX, index: lastIndex });
  return _getReturningHand({ frame, easing, span: release, lastGrip, handle });
}

/**
 * Samples the whole transfer at one frame: the packing copies, the closed
 * folio's rigid travel and, only when accepted, the unloading in Tool B.
 * Read by `PortableWorkTransfer`, which hands it to every part it draws.
 */
export function getTransferSceneFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): TransferScene {
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const schedule = getTransferScheduleFromMotion(motion);
  const getProgress = (span: TransferSpan) => {
    return getForwardProgress({ ...span, frame, easing });
  };
  const folioX = Motion.mix({
    t: getProgress(schedule.travel),
    from: folio.openX,
    to: folio.carrierX,
  });
  const opening =
    input.transferState === "accepted" ? getProgress(schedule.open) : 0;
  const copies = _getCopies({ frame, input, easing, schedule, folioX });
  return {
    schedule,
    folioX,
    coverage: getProgress(schedule.close) * (1 - opening),
    copies,
    hand: _getHand({ frame, input, easing, schedule, copies, folioX }),
    owner: { x: folioX + OWNER.offsetX, y: OWNER.y },
  };
}
