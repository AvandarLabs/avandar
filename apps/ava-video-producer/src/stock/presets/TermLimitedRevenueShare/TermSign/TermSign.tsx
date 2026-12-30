import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPeriodAmounts } from "../getPeriodAmounts";
import { TERM_CUES } from "../revenueCues.constants";
import { BAR, REVENUE_LAYOUTS } from "../revenueLayout.constants";
import { getSignWordsRoom } from "./getSignWordsRoom";
import { SignHandle } from "./SignHandle";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };

/** Frames the handle takes to turn, at normal tempo. */
const TURN_FRAMES = 17;

/** The middle of the part that the first period shares out. */
function _getSharedMiddle(input: Input): number {
  const [operating, distribution] = getPeriodAmounts({
    input,
    index: 0,
  }).amounts;
  const { bar } = REVENUE_LAYOUTS[input.arrangementLayout].periods[0];
  const share = (operating + distribution / 2) / input.periods[0].receiptsMinor;
  return bar.x + share * BAR.width;
}

/**
 * The end of the agreement: a valve on the shared part of the first bar. Its
 * handle turns across, and then the author's words say what has ended.
 */
export function TermSign({ frame, input }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { sign, turn, closed, read } = TERM_CUES;
  const place = REVENUE_LAYOUTS[input.arrangementLayout];
  const x = _getSharedMiddle(input);
  const end = Math.min(turn + motion.scale(TURN_FRAMES), closed);
  const { easing } = motion.travel;
  const turned = getSteadyProgress({ frame, from: turn, to: end, easing });
  const text = input.arrangement.termBoundaryLabel;
  const room = getSignWordsRoom({ x, sign: place.sign });
  const type = useRoomyType({ step: "xs", rooms: [{ ...room, text }] });
  return (
    <g>
      <CueFadeIn
        data-term-sign="true"
        frame={frame}
        cue={sign}
        last={turn}
        step="press"
      >
        <SignHandle
          x={x}
          y={place.sign.y}
          bottom={place.periods[0].bar.y}
          turned={turned}
        />
      </CueFadeIn>
      <CueFadeIn frame={frame} cue={end + 1} last={read} step="reveal">
        <LabelInRoom
          {...room}
          text={text}
          y={room.y + type.drop}
          fontSize={type.fontSize}
          fit={{
            slotId: "arrangement.termBoundaryLabel",
            fieldPath: ["arrangement", "termBoundaryLabel"],
          }}
        />
      </CueFadeIn>
    </g>
  );
}
