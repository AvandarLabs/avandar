import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./UncertaintyUnfold.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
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
  input,
  lowerX,
  upperX,
  pointX,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const values = [
    { field: "lower", value: input.estimate.lower, x: lowerX, slot: 100 },
    { field: "point", value: input.estimate.point, x: pointX, slot: 480 },
    { field: "upper", value: input.estimate.upper, x: upperX, slot: 860 },
  ];
  return (
    <g opacity={opacity}>
      {values.map(({ field, value, x, slot }, index) => {
        return (
          <g key={field}>
            <SketchedShape
              shape={{ kind: "path", d: `M${x} 326 L${slot} 362` }}
              profile={tokens.sketch.shape}
              stroke={tokens.color.line}
              fill="none"
            />
            <FitText
              text={String(value)}
              fit={{
                slotId: `estimate.${field}`,
                fieldPath: ["estimate", field],
              }}
              x={slot}
              y={384}
              width={228}
              fontSize={12}
              maxLines={2}
              anchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
              normalizeWhitespace
              breakLongWords
            />
          </g>
        );
      })}
    </g>
  );
}
