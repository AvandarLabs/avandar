import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  targetX: number;
  index: number;
  x: number;
  slotWidth: number;
  color: string;
  container: TextFitContainer;
};
/** A leader connects each external label slot to its own segment. */
export function ScheduleLabelBackdrop({
  targetX,
  index,
  x,
  slotWidth,
  color,
  container,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${targetX} 371 V${382 + index * 3} L${x + slotWidth / 2} 414`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={color}
        strokeOpacity={atomic.opacity["55"]}
      />
      <rect
        data-label-slot={index}
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
      />
    </g>
  );
}
