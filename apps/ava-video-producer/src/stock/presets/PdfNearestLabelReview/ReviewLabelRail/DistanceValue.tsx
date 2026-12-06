import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReviewLiteral } from "../ReviewLiteral";
import { ReviewTiming } from "../ReviewTiming";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  labelId: string;
  index: number;
  container: TextFitContainer;
  distance: number;
  y: number;
  frame: number;
};
/** The measured distance, shown while the measure holds. */
export function DistanceValue({
  labelId,
  index,
  container,
  distance,
  y,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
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
      <ReviewLiteral
        fit={{
          slotId: `labels.${index}.distance`,
          fieldPath: ["labels", index],
          container,
        }}
        value={`≈ ${distance.toPrecision(3)}`}
        x={582}
        y={y + 78}
      />
    </g>
  );
}
