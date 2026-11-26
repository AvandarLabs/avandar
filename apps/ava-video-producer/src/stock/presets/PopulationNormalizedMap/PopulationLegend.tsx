import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LegendScale } from "./LegendScale";
import { PopulationCheckedLabel } from "./PopulationCheckedLabel";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getLegendEntries(
  input: Readonly<Input>,
  legendText: string,
  maximum: number,
): ReadonlyArray<readonly [string, string]> {
  return [
    ["copy.context", input.copy.context],
    ["copy.legend", legendText],
    ["colorDomains.range", `0 – ${maximum}`],
    ["copy.records", input.copy.records],
    ["copy.population", input.copy.population],
    ["copy.per", input.copy.per],
    ["periodLabel", input.periodLabel],
    ["rateBase", String(input.rateBase)],
  ];
}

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
  const entries = _getLegendEntries(input, legendText, maximum);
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
        {entries.map(([slotId, text]) => {
          return (
            <PopulationCheckedLabel key={slotId} slotId={slotId} text={text} />
          );
        })}
      </g>
      {isNormalized ? (
        <g>
          <PopulationCheckedLabel
            slotId="rateBase.normalized"
            text={String(input.rateBase)}
          />
        </g>
      ) : undefined}
    </g>
  );
}
