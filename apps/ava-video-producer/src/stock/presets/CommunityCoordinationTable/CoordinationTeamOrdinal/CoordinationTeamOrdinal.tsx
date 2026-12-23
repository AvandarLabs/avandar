import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getTeamMarkerPoseFromInputAndFrame } from "../getTeamMarkerPoseFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  index: number;
  container: TextFitContainer;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  x: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["x"];
  y: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["y"];
};
/** Labels the physical token with its stable team number. */
export function CoordinationTeamOrdinal({
  index,
  container,
  tokens,
  x,
  y,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <MeasuredSvgText
        role="data"
        fit={{
          slotId: `teams.${index}.ordinal`,
          fieldPath: ["teams", index],
          container,
        }}
      >
        <text
          data-team-key
          x={x}
          y={y + 3}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
          textAnchor="middle"
          fill={tokens.color.text}
        >
          {index + 1}
        </text>
      </MeasuredSvgText>
    </>
  );
}
