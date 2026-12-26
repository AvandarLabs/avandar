import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColumnX } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = {
  visitId: string;
  index: number;
  numRecorded: number;
  numPeople: number;
  accent: string;
};

const BASELINE = 150;

/** How many of the whole cohort were recorded at a visit. */
export function VisitFraction({
  visitId,
  index,
  numRecorded,
  numPeople,
  accent,
}: Readonly<Props>): ReactNode {
  const { secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { fontFamily, fontWeight, fontSize } = secondary;
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{ slotId: `visits.${index}.fraction`, fieldPath: ["participants"] }}
    >
      <text
        data-fraction={visitId}
        x={getColumnX(index)}
        y={BASELINE}
        {...{ fontFamily, fontWeight, fontSize }}
        fill={accent}
        textAnchor="middle"
      >
        {numRecorded}/{numPeople}
      </text>
    </MeasuredSvgText>
  );
}
