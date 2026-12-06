import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LockOriginalOrder } from "./LockOriginalOrder";
import { LockRequests } from "./LockRequests";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  operation: Input["operations"][number];
  index: number;
  accent: string;
};
/** The cue the request strips start to sort on, once lifted. */
const SORT_CUE = 61;
/** The cue the strips are sorted and the lifted request drops back on. */
const SORTED_CUE = 82;
/** Request strips sort geometrically before either operation acquires a key. */
export function LockOperation(props: Readonly<Props>): ReactNode {
  const { frame, input, operation, index, accent } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const travel = motion.travel.easing;
  // The strips sort between the lift and the drop, cue to cue.
  const sorting = Motion.ramp({
      frame,
      at: SORT_CUE,
      dur: SORTED_CUE - SORT_CUE,
      easing: travel,
    }),
    y = 180 + index * 200;
  return (
    <g data-operation={operation.id}>
      <LabelSlots
        labels={[[operation.label, 50, y + 10, 245, 18, 3]]}
        fits={[
          {
            slotId: `operations.${index}.label`,
            fieldPath: ["operations", index, "label"],
          },
        ]}
      />
      <LockRequests
        {...{
          input,
          operation,
          index,
          frame,
          accent,
          sorting,
          y,
          travel,
          motion,
          tokens,
          scales,
        }}
      />
      <LockOriginalOrder {...{ input, operation, index, y, atomic }} />
    </g>
  );
}
