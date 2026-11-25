import { Motion } from "../../../../motion";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReviewTiming } from "../ReviewTiming";
import type { ReactNode } from "react";

type Props = {
  index: number;
  labelId: string;
  distance: number;
  y: number;
  frame: number;
};
/** The measured distance, shown while the measure holds. */
export function DistanceValue({
  index,
  labelId,
  distance,
  y,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const distanceSlot = useStockRawTextSlot(`labels.${index}.distance`);
  return (
    <g
      data-distance-value={labelId}
      opacity={Motion.ramp({
        frame,
        at: ReviewTiming.MEASURE_CUE,
        dur: ReviewTiming.STATUS_CUE - ReviewTiming.MEASURE_CUE,
        easing: motion.reveal.easing,
      })}
    >
      <LiteralDataText
        slotContext={distanceSlot}
        value={`≈ ${distance.toPrecision(3)}`}
        x={582}
        y={y + 78}
      />
    </g>
  );
}
