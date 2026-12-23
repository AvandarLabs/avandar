import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { useDonorTokenPresentation } from "./useDonorTokenPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useDonorTokenPresentation>,
  "requestOrdinal" | "tokens" | "ordinalSize" | "data" | "token" | "earmarkTag"
>;
/** Render the donor request ordinal. */
export function DonorRequestOrdinal(props: Readonly<Props>): ReactNode {
  const { token } = props;
  return (
    <MeasuredSvgText
      role="data"
      offset={{ x: token.x, y: token.y }}
      fit={{
        slotId: `tokens.${token.donorIndex}.${token.unitIndex}.ordinal`,
        fieldPath: ["contributions", token.donorIndex, "earmarkedRequestId"],
        bounds: props.earmarkTag.ordinalBounds,
      }}
    >
      <text
        x={0}
        y={17}
        textAnchor="middle"
        fontSize={props.ordinalSize}
        fontWeight={props.data.fontWeight}
        fontFamily={props.data.fontFamily}
        fill={props.tokens.color.ground}
      >
        {props.requestOrdinal}
      </text>
    </MeasuredSvgText>
  );
}
