import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HistogramOrdinal } from "./HistogramOrdinal";
import { type CaseProps as Props } from "./HistogramSegmentsShared.types";
import type { ReactNode } from "react";

function _getFillOpacity({
  isInvestigated,
  frame,
  motion,
  initial,
  dimmed,
}: Readonly<FillOpacityOptions>): number {
  return isInvestigated
    ? Motion.mix({
        t: motion.ramp(frame, 36, motion.scale(48)),
        from: initial,
        to: 1,
      })
    : dimmed;
}

/** One case's numbered segment, lit once its investigation is linked. */
export function HistogramCase({
  position: { record, index, histogramX, histogramY, isInvestigated },
  frame,
  accent,
}: Props): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const bounds = {
    x: histogramX - 15,
    y: histogramY - 13,
    width: 30,
    height: 15,
  };
  const isLit = isInvestigated && frame >= 36;
  const fillOpacity = _getFillOpacity({
    isInvestigated,
    frame,
    motion,
    initial: atomic.opacity["45"],
    dimmed: tokens.alpha.dimmed,
  });
  return (
    <g
      data-histogram-case={record.id}
      data-onset-bin={record.onsetBinId ?? undefined}
      data-unknown-onset={record.onsetBinId === null}
    >
      <rect
        {...bounds}
        fill={isLit ? accent : tokens.color.accentAlt}
        fillOpacity={fillOpacity}
      />
      <HistogramOrdinal
        index={index}
        bounds={bounds}
        x={histogramX}
        y={histogramY - 1}
        fill={isLit ? tokens.color.onAccent : tokens.color.text}
        role={tokens.text.graphic.data}
      />
    </g>
  );
}

type FillOpacityOptions = {
  isInvestigated: boolean;
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  initial: number;
  dimmed: number;
};
