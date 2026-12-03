import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UncertaintyCheckedLabel } from "./UncertaintyCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  lowerX: number;
  upperX: number;
  pointX: number;
  opacity: number;
};
/**
 * External value slots retain endpoint ownership even for coincident
 * markers.
 */
export function UncertaintyValues({
  lowerX,
  upperX,
  pointX,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const values = [
    { slotId: "estimate.lower", x: lowerX, slot: 100 },
    { slotId: "estimate.point", x: pointX, slot: 480 },
    { slotId: "estimate.upper", x: upperX, slot: 860 },
  ];
  return (
    <g opacity={opacity}>
      {values.map(({ slotId, x, slot }, index) => {
        return (
          <g key={index}>
            <SketchedShape
              shape={{ kind: "path", d: `M${x} 326 L${slot} 362` }}
              profile={tokens.sketch.shape}
              stroke={tokens.color.line}
              fill="none"
            />
            <UncertaintyCheckedLabel slotId={slotId} />
          </g>
        );
      })}
    </g>
  );
}
