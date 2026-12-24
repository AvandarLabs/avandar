import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULE, SHORT_RULE_WIDTH } from "./getLongRuleDyFromOutput";
import { HEADINGS } from "./rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = {
  outputId: string;
  index: number;
  text: string;
  /** Its baseline. */
  y: number;
  /** Whether it runs on under the ruler. */
  isLong: boolean;
};

const LONG_WIDTH = 864;
/** The ground of a rule that reaches the couplings, to hide them behind it. */
const GROUND = { side: 4, above: 10.5, below: 4 };

/** The rule an output follows. */
export function RehearsalRule({
  outputId,
  index,
  text,
  y,
  isLong,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const layout = useLabelInRoom({
    text,
    fit: {
      slotId: `outputs.${index}.rule`,
      fieldPath: ["outputs", index, "multiplier"],
    },
    x: HEADINGS.x,
    y,
    bottom: y,
    width: isLong ? LONG_WIDTH : SHORT_RULE_WIDTH,
    ...RULE,
  });
  const width = layout ? getPaintedWidthFromLayout(layout) : 0;
  return (
    <g data-rule={outputId}>
      {width > HEADINGS.width ? (
        <rect
          data-rule-ground
          x={HEADINGS.x - GROUND.side}
          y={y - GROUND.above}
          width={width + 2 * GROUND.side}
          height={GROUND.above + GROUND.below}
          fill={color.ground}
        />
      ) : undefined}
      <PaintedFitText fitted={layout} color={color.textMuted} />
    </g>
  );
}
