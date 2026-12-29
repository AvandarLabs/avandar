import { propEq } from "@avandar/utils";
import { Motion } from "../../../../motion";
import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import { getCarryPoint, type Point } from "./getCarryPoint";
import { getTransferPoint } from "./seedShareHelpers";
import type { SeedTransfer } from "../getSeedTransfersFromBalances";
import type { GetProgress } from "./useSeedScene";

/** What the reaching hand is busy with. */
export type SeedAction = SeedTransfer["action"] | "furrow";

/** Where the cultivator stands, and the hand that reaches, while one does. */
export type CultivatorPose = {
  /** The shoulders. */
  x: number;
  hand?: Point & { action: SeedAction };
};

/** What happens from one frame on, until the next move starts. */
type Move = {
  from: number;
  to: number;
  getPose: (t: number) => CultivatorPose;
};
type MoveParts = {
  transfer: SeedTransfer;
  scale: (numFrames: number) => number;
};

const { band, bed, cultivator, floor, mat } = SEED_PLACES;
/** The hand works this far to the right of the shoulders. */
const REACH = 60;
/** Where the hand hangs beside the body. */
const REST = { x: 10 * cultivator.scale, y: 5 * cultivator.scale };
/** The empty hand passes over the walls of the jar and the tray here. */
const EMPTY_TOP = 268;
/** Wider turns than with seed in the hand, which take less time. */
const EMPTY_TURN = 40;
/** The right end of the furrow, where the hand sets it on. */
const FURROW_START = { x: bed.end, y: floor };
const FURROW_END = { x: bed.x, y: floor };
/** Without a loss the cultivator walks to the bed before the season starts. */
const WALK_TO_BED = 84;
const WALK_TO_LOSS = { from: 56, usual: 8, longest: 10 };

/** The middle of the upper side of the seed, where the hand holds it. */
function _getHold({
  transfer,
  end,
}: Readonly<{ transfer: SeedTransfer; end: "fromX" | "toX" }>): Point {
  return { x: transfer[end] + transfer.width / 2, y: band.y };
}

function _getWorkingPose(
  hand: Required<CultivatorPose>["hand"],
): CultivatorPose {
  return { x: hand.x - REACH, hand };
}

/** The arm on its way from beside the body to what it works on. */
function _getReachingPose({
  t,
  target,
  action,
}: Readonly<{ t: number; target: Point; action: SeedAction }>): CultivatorPose {
  const x = target.x - REACH;
  if (t === 0) {
    return { x };
  }
  return {
    x,
    hand: {
      x: Motion.mix({ t, from: x + REST.x, to: target.x }),
      y: Motion.mix({ t, from: cultivator.y + REST.y, to: target.y }),
      action,
    },
  };
}

type GetReachOptions = {
  at: number;
  longest: number;
  scale: MoveParts["scale"];
  target: Point;
  action: SeedAction;
};

function _getReach({
  at,
  longest,
  scale,
  ...reach
}: Readonly<GetReachOptions>): Move {
  return {
    from: at - Math.min(scale(longest - 1), longest),
    to: at,
    getPose: (t) => {
      return _getReachingPose({ ...reach, t });
    },
  };
}

/** The arm goes back beside the body after a landing. */
function _getRelease({ transfer, scale }: Readonly<MoveParts>): Move {
  const target = _getHold({ transfer, end: "toX" });
  return {
    from: transfer.lands,
    to: transfer.lands + Math.min(scale(3), 3),
    getPose: (t) => {
      return _getReachingPose({ t: 1 - t, target, action: transfer.action });
    },
  };
}

function _getWalk({
  startX,
  endX,
  ...span
}: Readonly<{ from: number; to: number; startX: number; endX: number }>): Move {
  return {
    ...span,
    getPose: (t) => {
      return { x: Motion.mix({ t, from: startX, to: endX }) - REACH };
    },
  };
}

type GetCrossingOptions = {
  from: number;
  to: number;
  start: Point;
  end: Point;
  action: SeedAction;
};

/** The hand goes on to its next work, over whatever stands between. */
function _getCrossing({
  from,
  to,
  start,
  end,
  action,
}: Readonly<GetCrossingOptions>): Move {
  return {
    from,
    to,
    getPose: (t) => {
      const point = getCarryPoint({
        from: start,
        to: end,
        top: EMPTY_TOP,
        largestTurn: EMPTY_TURN,
        progress: t,
      });
      return _getWorkingPose({ ...point, action });
    },
  };
}

/** The hand that holds the seed of a transfer. */
function _getCarry({
  transfer,
  getProgress,
}: Readonly<{ transfer: SeedTransfer; getProgress: GetProgress }>): Move {
  return {
    from: transfer.leaves,
    to: transfer.lands,
    getPose: () => {
      const { x, y } = getTransferPoint({ transfer, getProgress });
      const { action, width } = transfer;
      return _getWorkingPose({ x: x + width / 2, y, action });
    },
  };
}

/** From the jar or the tray to the bed, before the furrow. */
function _getMovesToBed({
  reserve,
  loss,
  scale,
}: Readonly<{
  reserve: SeedTransfer;
  loss: SeedTransfer | undefined;
  scale: MoveParts["scale"];
}>): Move[] {
  const action = "furrow" as const;
  return loss
    ? [
        _getCrossing({
          from: SEED_CUES.discarded,
          to: SEED_CUES.furrow,
          start: _getHold({ transfer: loss, end: "toX" }),
          end: FURROW_START,
          action,
        }),
      ]
    : [
        _getWalk({
          from: WALK_TO_BED,
          to: SEED_CUES.discarded,
          startX: _getHold({ transfer: reserve, end: "toX" }).x,
          endX: FURROW_START.x,
        }),
        _getReach({
          at: SEED_CUES.furrow,
          longest: 6,
          target: FURROW_START,
          action,
          scale,
        }),
      ];
}

/** The furrow, the way back to the jar, and the sowing. */
function _getSowingMoves({
  transfer,
  scale,
  getProgress,
}: Readonly<MoveParts & Readonly<{ getProgress: GetProgress }>>): Move[] {
  const { furrow, ready, taken } = SEED_CUES;
  return [
    {
      from: furrow,
      to: getFurrowEnd(scale),
      getPose: (t) => {
        const x = Motion.mix({ t, from: FURROW_START.x, to: FURROW_END.x });
        return _getWorkingPose({ x, y: floor, action: "furrow" });
      },
    },
    _getCrossing({
      from: ready,
      to: taken,
      start: FURROW_END,
      end: _getHold({ transfer, end: "fromX" }),
      action: "sowing",
    }),
    _getCarry({ transfer, getProgress }),
    _getRelease({ transfer, scale }),
  ];
}

/** The walk to a loss in the jar, and the way of the loss to the tray. */
function _getLossMoves({
  reserve,
  transfer,
  scale,
  getProgress,
}: Readonly<
  MoveParts & Readonly<{ reserve: SeedTransfer; getProgress: GetProgress }>
>): Move[] {
  const target = _getHold({ transfer, end: "fromX" });
  const { from, usual, longest } = WALK_TO_LOSS;
  return [
    _getWalk({
      from,
      to: from + Math.min(scale(usual), longest),
      startX: _getHold({ transfer: reserve, end: "toX" }).x,
      endX: target.x,
    }),
    _getReach({
      at: transfer.leaves,
      longest: 6,
      action: transfer.action,
      target,
      scale,
    }),
    _getCarry({ transfer, getProgress }),
    _getRelease({ transfer, scale }),
  ];
}

/** The frame on which the furrow is drawn to its end. */
export function getFurrowEnd(scale: MoveParts["scale"]): number {
  return SEED_CUES.furrow + Math.min(scale(6), 7);
}

type GetMovesOptions = {
  reserve: SeedTransfer;
  loss: SeedTransfer | undefined;
  sowing: SeedTransfer | undefined;
  getProgress: GetProgress;
  scale: MoveParts["scale"];
};

/** Every move of an input that keeps seed, in the order they start. */
function _getMoves({
  reserve,
  loss,
  sowing,
  ...parts
}: Readonly<GetMovesOptions>): Move[] {
  return [
    _getReach({
      at: reserve.leaves,
      longest: 10,
      action: reserve.action,
      target: _getHold({ transfer: reserve, end: "fromX" }),
      scale: parts.scale,
    }),
    _getCarry({ ...parts, transfer: reserve }),
    _getRelease({ ...parts, transfer: reserve }),
    ...(loss ? _getLossMoves({ ...parts, reserve, transfer: loss }) : []),
    ...(sowing
      ? [
          ..._getMovesToBed({ ...parts, reserve, loss }),
          ..._getSowingMoves({ ...parts, transfer: sowing }),
        ]
      : []),
  ];
}

/**
 * The cultivator on a frame. They walk behind the places, always to the left
 * of what the hand works on, and the hand stays on the seed from its pick up
 * to its landing. Without kept seed there is nothing to do, and they stand.
 */
export function getCultivatorPose({
  frame,
  transfers,
  ...parts
}: Readonly<{
  frame: number;
  transfers: readonly SeedTransfer[];
  getProgress: GetProgress;
  scale: MoveParts["scale"];
}>): CultivatorPose {
  const [reserve, loss, sowing] = (["stored", "lost", "sown"] as const).map(
    (place) => {
      return transfers.find(propEq("place", place));
    },
  );
  if (!reserve) {
    return { x: mat.x + band.fullWidth / 2 - REACH };
  }
  const moves = _getMoves({ ...parts, reserve, loss, sowing });
  const started = moves.filter(({ from }) => {
    return from <= frame;
  });
  const move = started.at(-1) ?? moves[0];
  return move.getPose(parts.getProgress(move));
}
