import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LegendScale } from "./LegendScale";
import { PopulationLegendCopy } from "./PopulationLegendCopy";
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
  const maximumField = isNormalized ? "normalizedMaximum" : "countMaximum";
  const maximum = input.colorDomains[maximumField];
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
      <PopulationLegendCopy {...{ input, isNormalized }} />
      {isNormalized ? (
        <LabelSlots
          fits={[{ slotId: "map.rateBase", fieldPath: ["rateBase"] }]}
          labels={[[String(input.rateBase), 40, 140, 200, 12, 1]]}
        />
      ) : undefined}
    </g>
  );
}
