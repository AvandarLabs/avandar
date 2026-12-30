import {
  MeasuredSvgText,
  type MeasuredSvgTextFit,
} from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useRequestTag } from "./useRequestTag";
import type { ReactNode } from "react";

/** The baseline of the number, from the middle of a credit. */
const BASELINE = 17;

type Props = {
  requestNumber: number;
  /** How much larger than on a credit it is. */
  scale?: number;
  /** Where the credit is that the tag hangs from, if a group moves it. */
  offset?: { x: number; y: number };
  color: string;
  fit: Omit<MeasuredSvgTextFit, "bounds">;
};

/** The number of a request on its tag. */
export function RequestTagNumber({
  requestNumber,
  scale = 1,
  offset,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { numberBounds, numberSize } = useRequestTag();
  const { x, y, width, height } = numberBounds;
  return (
    <MeasuredSvgText
      role="data"
      offset={offset}
      fit={{
        ...fit,
        bounds: {
          x: x * scale,
          y: y * scale,
          width: width * scale,
          height: height * scale,
        },
      }}
    >
      <text
        x={0}
        y={BASELINE * scale}
        textAnchor="middle"
        fontSize={numberSize * scale}
        fontWeight={data.fontWeight}
        fontFamily={data.fontFamily}
        fill={color}
      >
        {requestNumber}
      </text>
    </MeasuredSvgText>
  );
}
