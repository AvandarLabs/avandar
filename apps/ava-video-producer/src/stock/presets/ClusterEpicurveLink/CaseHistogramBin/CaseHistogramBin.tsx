import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterCheckedRawText } from "../ClusterCheckedRawText";
import type { ReactNode } from "react";

type Props = { index: number; isUnknown: boolean };

/** One histogram baseline rule and axis label below the stacked segments. */
export function CaseHistogramBin({
  index,
  isUnknown,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const data = tokens.text.graphic.data;
  return (
    <g>
      <SketchedShape
        shape={{
          kind: "line",
          x1: 348 + index * 38,
          y1: 343,
          x2: 382 + index * 38,
          y2: 343,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
      />
      <ClusterCheckedRawText
        slotId={`histogram.bins.${index}.axis`}
        fill={tokens.color.textMuted}
      >
        <text
          x={365 + index * 38}
          y={361}
          textAnchor="middle"
          fill={tokens.color.textMuted}
          fontFamily={data.fontFamily}
          fontWeight={data.fontWeight}
          fontSize={data.fontSize}
        >
          {isUnknown ? "?" : index + 1}
        </text>
      </ClusterCheckedRawText>
    </g>
  );
}
