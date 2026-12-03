import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterCheckedRawText } from "../ClusterCheckedRawText";
import { type CaseProps as Props } from "./HistogramSegmentsShared.types";
import type { ReactNode } from "react";
/** One case's numbered segment, lit once its investigation is linked. */
export function HistogramCase({
  position: { record, index, histogramX, histogramY, isInvestigated },
  frame,
  accent,
}: Props): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const data = tokens.text.graphic.data;
  const isLit = isInvestigated && frame >= 36;
  const fill = isLit ? tokens.color.onAccent : tokens.color.text;
  const ramp = motion.ramp(frame, 36, motion.scale(48));
  const fillOpacity = isInvestigated
    ? Motion.mix({ t: ramp, from: atomic.opacity["45"], to: 1 })
    : tokens.alpha.dimmed;
  return (
    <g
      data-histogram-case={record.id}
      data-onset-bin={record.onsetBinId ?? undefined}
      data-unknown-onset={record.onsetBinId === null}
    >
      <rect
        x={histogramX - 15}
        y={histogramY - 13}
        width={30}
        height={15}
        fill={isLit ? accent : tokens.color.accentAlt}
        fillOpacity={fillOpacity}
      />
      <ClusterCheckedRawText slotId={`cases.${index}.segment`} fill={fill}>
        <text
          x={histogramX}
          y={histogramY - 1}
          fontFamily={data.fontFamily}
          fontWeight={data.fontWeight}
          fontSize={data.fontSize}
          fill={fill}
          textAnchor="middle"
        >
          {index + 1}
        </text>
      </ClusterCheckedRawText>
    </g>
  );
}
