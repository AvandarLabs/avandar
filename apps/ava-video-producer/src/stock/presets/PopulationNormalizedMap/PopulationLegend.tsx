import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LegendScale } from "./LegendScale";
import { PopulationCheckedLabel } from "./PopulationCheckedLabel";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The changed measure has an explicit legend and unchanged period and base. */
export function PopulationLegend({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const isNormalized = frame >= 72;
  const maximum = isNormalized
    ? input.colorDomains.normalizedMaximum
    : input.colorDomains.countMaximum;
  const legendText = isNormalized
    ? input.copy.normalizedLegend
    : input.copy.countLegend;
  return (
    <g
      data-legend-measure={isNormalized ? "normalized" : "count"}
      data-legend-maximum={maximum}
    >
      <LegendScale accent={accent} />
      <SketchedShape
        shape={{ kind: "line", x1: 40, y1: 515, x2: 620, y2: 515 }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
      />
      <g>
        <PopulationCheckedLabel slotId="copy.context" />
        <PopulationCheckedLabel slotId="copy.legend" text={legendText} />
        <PopulationCheckedLabel
          slotId="colorDomains.range"
          text={`0 – ${maximum}`}
        />
        <PopulationCheckedLabel slotId="copy.records" />
        <PopulationCheckedLabel slotId="copy.population" />
        <PopulationCheckedLabel slotId="copy.per" />
        <PopulationCheckedLabel slotId="periodLabel" />
        <PopulationCheckedLabel slotId="rateBase" />
      </g>
      {isNormalized ? (
        <g>
          <PopulationCheckedLabel slotId="rateBase.normalized" />
        </g>
      ) : undefined}
    </g>
  );
}
