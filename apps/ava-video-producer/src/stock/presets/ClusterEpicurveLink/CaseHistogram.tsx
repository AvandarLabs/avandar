import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HistogramLabels } from "./HistogramLabels/HistogramLabels";
import { HistogramSegments } from "./HistogramSegments/HistogramSegments";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * The complete ordered histogram retains a distinct unknown-time compartment.
 */
export function CaseHistogram(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {Array.from({ length: input.timeBins.length + 1 }, (_, index) => {
        return (
          <g key={index}>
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
            <MeasuredSvgText
              role="data"
              fit={_getBinOrdinalFit(index, input.timeBins.length)}
            >
              <text
                x={365 + index * 38}
                y={361}
                textAnchor="middle"
                fill={tokens.color.textMuted}
                fontFamily={tokens.text.graphic.data.fontFamily}
                fontWeight={tokens.text.graphic.data.fontWeight}
                fontSize={tokens.text.graphic.data.fontSize}
              >
                {index === input.timeBins.length ? "?" : index + 1}
              </text>
            </MeasuredSvgText>
          </g>
        );
      })}
      <HistogramSegments input={input} frame={frame} accent={accent} />
      <HistogramLabels input={input} />
    </g>
  );
}

function _getBinOrdinalFit(index: number, binCount: number) {
  return {
    slotId: `histogram.bins.${index}`,
    fieldPath: index === binCount ? ["copy", "unknown"] : ["timeBins", index],
  };
}
