import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterCheckedFitLabel } from "../ClusterCheckedFitLabel";
import { ClusterCheckedRawText } from "../ClusterCheckedRawText";
import { BinLabel } from "./BinLabel";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ReactNode } from "react";
/** Inputs for HistogramLabels. */
type Props = { input: Input };
/** Keyed chronological labels stay outside all bars and case-label rows. */
export function HistogramLabels({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {input.timeBins.map((bin, index) => {
        return <BinLabel key={bin.id} index={index} />;
      })}
      <ClusterCheckedRawText
        slotId="copy.unknownMarker"
        fill={tokens.color.textMuted}
      >
        <text
          x={620}
          y={84}
          fill={tokens.color.textMuted}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
        >
          ?
        </text>
      </ClusterCheckedRawText>
      <g>
        <ClusterCheckedFitLabel slotId="copy.unknown" />
      </g>
    </g>
  );
}
