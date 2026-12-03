import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterCheckedFitLabel } from "../ClusterCheckedFitLabel";
import { ClusterCheckedRawText } from "../ClusterCheckedRawText";
import type { ReactNode } from "react";

type Props = { index: number };

/** A time bin's number beside its label, three bins to a row. */
export function BinLabel({ index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const y = 385 + Math.floor(index / 3) * 48;
  return (
    <g>
      <ClusterCheckedRawText
        slotId={`timeBins.${index}.number`}
        fill={tokens.color.textMuted}
      >
        <text
          x={40 + (index % 3) * 195}
          y={y}
          fill={tokens.color.textMuted}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
        >
          {index + 1}
        </text>
      </ClusterCheckedRawText>
      <g>
        <ClusterCheckedFitLabel slotId={`timeBins.${index}.label`} />
      </g>
    </g>
  );
}
