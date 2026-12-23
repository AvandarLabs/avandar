import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  group: Input["groups"][number];
  index: number;
  frame: number;
  y: number;
};
/** Frames a shelf total takes to fade in. */
const TOTAL_FRAMES = 34;

function _getTotalFits(index: number) {
  return [
    {
      slotId: `groups.${index}.totalLabel`,
      fieldPath: ["copy", "total"],
    },
    {
      slotId: `groups.${index}.total`,
      fieldPath: ["groups", index, "items"],
    },
  ];
}

/** Exact collection sum shown in the authored common display unit. */
export function VolumeTotal({
  input,
  group,
  index,
  frame,
  y,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const total = group.items.reduce((sum, item) => {
    return sum + item.bytes;
  }, 0);
  return frame >= 111 ? (
    <g
      opacity={Motion.ramp({
        frame,
        at: 111,
        dur: motion.scale(TOTAL_FRAMES),
        easing: motion.reveal.easing,
      })}
      data-total-bytes={total}
    >
      <LabelSlots
        fits={_getTotalFits(index)}
        labels={[
          [input.copy.total, 55, y + 178, 370, 12, 1],
          [
            getByteLabelFromBytes({
              bytes: total,
              displayUnit: input.measure.displayUnit,
            }),
            440,
            y + 178,
            460,
            12,
            1,
          ],
        ]}
      />
    </g>
  ) : null;
}
