import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { getCardInBlock } from "./blockBoxHelpers";
import { BOUNDARY_CUES } from "./boundaryCues.constants";
import { CARD, WAITING, WORKER } from "./boundaryLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ProtectedWorkBoundary.schema";

type RequestPosition = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where the worker's hand is. */
  hand: { x: number; y: number };
};

/** The legs of the way, each from its cue on and complete by the next one. */
type Leg = { from: number; to: number; frames: number };

const { request, asked, turn, over, rested, released } = BOUNDARY_CUES;
/** Frames of each leg at normal tempo. */
const LEGS = {
  approach: { from: request, to: asked, frames: 24 },
  retreat: { from: turn, to: rested, frames: 36 },
  crossing: { from: turn, to: over, frames: 22 },
  descent: { from: over, to: rested, frames: 22 },
  /** The hand goes back after a request is left where it waits. */
  release: { from: rested, to: released, frames: 8 },
} satisfies Record<string, Leg>;

/** The box of the request as it stands in one block of the plan. */
function _getCardOverBlock({
  input: { slots },
  id,
}: Readonly<{ input: Input; id: string | null }>): {
  x: number;
  y: number;
  width: number;
} {
  const index = slots.findIndex(propEq("id", id ?? ""));
  return getCardInBlock({ index, numBlocks: slots.length });
}

/** How wide the request is: a waiting place has room for less than a block. */
function _getCardWidth(input: Input): number {
  const { requestedSlotId: id, placement } = input.request;
  const { width } = _getCardOverBlock({ input, id });
  const { widest, margin } = WAITING;
  return placement === "defer" ? Math.min(width, widest - 2 * margin) : width;
}

/**
 * Where the request and the worker's hand are. The request keeps to its rail
 * above the plan until all of it is over the block it was agreed to go to.
 * Without one it goes back beside the worker. The hand never leaves the lane.
 */
export function getRequestPositionFromInputAndFrame({
  frame,
  input,
  motion: { scale, travel },
}: Readonly<{
  frame: number;
  input: Input;
  motion: VideoMotion;
}>): RequestPosition {
  const getProgress = ({ from, to, frames }: Leg): number => {
    return getSteadyProgress({
      frame,
      from,
      to: Math.min(from + scale(frames), to),
      easing: travel.easing,
    });
  };
  const { requestedSlotId, agreedSlotId, placement } = input.request;
  const isDeferred = placement === "defer";
  const width = _getCardWidth(input);
  const block = _getCardOverBlock({ input, id: requestedSlotId });
  const askedX = block.x + (block.width - width) / 2;
  const agreed = _getCardOverBlock({ input, id: agreedSlotId });
  const { hand: home } = WORKER;
  const away = getProgress(isDeferred ? LEGS.retreat : LEGS.crossing);
  const x = Motion.mix({
    t: away,
    from: Motion.mix({
      t: getProgress(LEGS.approach),
      from: home.x,
      to: askedX,
    }),
    to: isDeferred ? WAITING.x + WAITING.margin : agreed.x,
  });
  const descent = isDeferred ? 0 : getProgress(LEGS.descent);
  const release = isDeferred ? getProgress(LEGS.release) : descent;
  return {
    x,
    y: Motion.mix({ t: descent, from: CARD.laneY, to: agreed.y }),
    width,
    height: CARD.height,
    hand: { x: Motion.mix({ t: release, from: x, to: home.x }), y: home.y },
  };
}
