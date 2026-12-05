import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  y: number;
  radius: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  index: number;
};

/** Renders the team legend key with authored geometry. */
export function CoordinationTeamCopyTeamLegendKey({
  y,
  radius,
  tokens,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `teams.${index}.legendKey`,
        fieldPath: ["teams", index],
        container: {
          left: 634,
          top: y - 14,
          width: 16,
          height: 18,
          radius,
          stroke: 0.5,
        },
      }}
    >
      <text
        data-team-legend-key
        x={642}
        y={y}
        textAnchor="middle"
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
        fill={tokens.color.text}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
