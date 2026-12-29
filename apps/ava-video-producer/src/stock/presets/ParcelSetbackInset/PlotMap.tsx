import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BuildingOnMap } from "./BuildingOnMap";
import { InnerLines } from "./InnerLines";
import { PlotNumbers } from "./PlotNumbers";
import { PlotOutlines } from "./PlotOutlines";
import { PlotSetback } from "./PlotSetback";
import { SETBACK_CUES } from "./setbackCues.constants";
import { MAP } from "./setbackPlaces.constants";
import { useInsetDistance } from "./useInsetDistance";
import type { Plot } from "./getPlotsFromInput";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  plots: readonly Plot[];
  frame: number;
  accent: string;
  hatchId: string;
};

/**
 * The plots in their true proportions. Outlines, numbers and the building
 * never move, and only the inner lines do. The numbers come last, so that no
 * line ever crosses one.
 */
export function PlotMap({
  input,
  plots,
  frame,
  accent,
  hatchId,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const distance = useInsetDistance({ frame, setback: input.setback });
  const hasSetOut = distance > 0;
  return (
    <g>
      <rect
        {...MAP.card}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
      />
      {hasSetOut
        ? plots.map((plot) => {
            return (
              <PlotSetback
                key={plot.id}
                {...{ plot, distance, hatchId }}
                isMeasured={input.showDimensions}
              />
            );
          })
        : undefined}
      <PlotOutlines {...{ plots, frame, accent }} />
      <BuildingOnMap
        {...{ frame, accent }}
        structure={input.structure}
        placement={input.placement}
      />
      {hasSetOut ? <InnerLines {...{ plots, distance }} /> : undefined}
      {frame < SETBACK_CUES.plots ? undefined : (
        <PlotNumbers {...{ plots, accent }} />
      )}
    </g>
  );
}
