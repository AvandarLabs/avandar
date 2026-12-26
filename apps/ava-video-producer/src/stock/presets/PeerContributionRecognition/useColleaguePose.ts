import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRecognitionSchedule } from "./getRecognitionSchedule";
import {
  CARD,
  getCardLeft,
  getChosenIndex,
  getContactPoint,
  HEAD_RISE,
  RESTING_HAND,
  SHOULDERS,
  type Point,
} from "./recognitionLayout.constants";
import { useCardCorner } from "./useCardCorner";
import type { Input } from "./PeerContributionRecognition.schema";

/** Where the colleague's near hand is and where they look. */
export type ColleaguePose = { hand: Point; eye: Point };

/** How far an eye is from the middle of the head when it looks to a side. */
const EYE_REACH = 5.5;

const COLLEAGUE_HEAD: Point = {
  x: SHOULDERS.colleague.x,
  y: SHOULDERS.colleague.y - HEAD_RISE,
};
const MAKER_HEAD: Point = {
  x: SHOULDERS.maker.x,
  y: SHOULDERS.maker.y - HEAD_RISE,
};

function _mix({
  t,
  from,
  to,
}: Readonly<{ t: number; from: Point; to: Point }>): Point {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}

/** The place of an eye in the head when it looks at a point. */
function _getEyeFromGoal(goal: Point): Point {
  const [x, y] = [goal.x - COLLEAGUE_HEAD.x, goal.y - COLLEAGUE_HEAD.y];
  const distance = Math.hypot(x, y);
  return {
    x: COLLEAGUE_HEAD.x + (EYE_REACH * x) / distance,
    y: COLLEAGUE_HEAD.y + (EYE_REACH * y) / distance,
  };
}

/**
 * The colleague on one frame. Hand and eyes go to the chosen work together,
 * then the hand comes back and the eyes turn to the maker.
 */
export function useColleaguePose({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ColleaguePose {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const getCorner = useCardCorner();
  const { easing } = motion.travel;
  const { reach, retract } = getRecognitionSchedule(motion);
  const index = getChosenIndex(input);
  const numWorks = input.contributions.length;
  const contact = getContactPoint({
    index,
    numWorks,
    corner: getCorner(input.contributions[index].artifact),
    side: "right",
  });
  const work = {
    x: getCardLeft({ index, numWorks }) + CARD.width / 2,
    y: CARD.top + CARD.height / 2,
  };
  const isReaching = frame <= retract.from;
  const t = getSteadyProgress({
    frame,
    ...(isReaching ? reach : retract),
    easing,
  });
  const [atRest, atWork, atMaker] = [
    COLLEAGUE_HEAD,
    _getEyeFromGoal(work),
    _getEyeFromGoal(MAKER_HEAD),
  ];
  return isReaching
    ? {
        hand: _mix({ t, from: RESTING_HAND, to: contact }),
        eye: _mix({ t, from: atRest, to: atWork }),
      }
    : {
        hand: _mix({ t, from: contact, to: RESTING_HAND }),
        eye: _mix({ t, from: atWork, to: atMaker }),
      };
}
