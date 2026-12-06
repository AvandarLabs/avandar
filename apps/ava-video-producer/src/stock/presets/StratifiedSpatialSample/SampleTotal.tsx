import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** How long each aggregate quantity counts up from zero. */
const COUNT_FRAMES = 28;

type Props = {
  frame: number;
  quantity: number;
  index: number;
  field: string;
  name: string;
};

/** Fits each count's animated states and paints the current state. */
export function SampleTotal({
  frame,
  quantity,
  index,
  field,
  name,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const countAt = 108 + index * motion.stagger.list;
  const displayedQuantity = motion.count(
    frame,
    countAt,
    quantity,
    motion.scale(COUNT_FRAMES),
  );
  return (
    <g
      opacity={motion.ramp(frame, countAt, motion.panel, motion.reveal.easing)}
    >
      <Text
        x={40 + index * 310}
        y={552}
        role="question"
        fit={{
          slotId: `counts.${name}`,
          fieldPath: [field],
          envelopeTexts: Array.from(
            { length: quantity + 1 },
            (_unused, count) => {
              return String(count);
            },
          ),
        }}
      >
        {displayedQuantity}
      </Text>
    </g>
  );
}
