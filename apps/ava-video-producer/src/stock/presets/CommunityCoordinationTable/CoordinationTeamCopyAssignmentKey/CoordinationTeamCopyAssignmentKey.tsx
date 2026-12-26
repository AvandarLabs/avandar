import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { getCoordinationRingFit } from "../getCoordinationRingFit";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = {
  y: number;
  teamIndex: number;
  slotId: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
  placeIndex: number;
};

/** Renders the assignment key with authored geometry. */
export function CoordinationTeamCopyAssignmentKey({
  y,
  teamIndex,
  slotId,
  tokens,
  color,
  placeIndex,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="data"
      fit={getCoordinationRingFit({
        slotId,
        fieldPath: ["teams", teamIndex],
        cx: 642,
        cy: y + 43,
        r: 9,
      })}
    >
      <text
        data-assignment-key
        x={642}
        y={y + 47}
        textAnchor="middle"
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
        fill={color}
      >
        {String.fromCharCode(65 + placeIndex)}
      </text>
    </MeasuredSvgText>
  );
}
