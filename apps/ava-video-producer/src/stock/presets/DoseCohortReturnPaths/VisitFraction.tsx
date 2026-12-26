import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  visit: Input["visits"][number];
  index: number;
  x: number;
  accent: string;
};

/** Paints one recorded-participant fraction as its visit column moves. */
export function VisitFraction({
  input,
  visit,
  index,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const { secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const count = input.participants.filter((person) => {
    return person.records.some((record) => {
      return record.visitId === visit.id && record.state === "recorded";
    });
  }).length;
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{ slotId: `visits.${index}.fraction`, fieldPath: ["participants"] }}
    >
      <text
        data-fraction={visit.id}
        x={x}
        y={150}
        fontFamily={secondary.fontFamily}
        fontWeight={secondary.fontWeight}
        fontSize={secondary.fontSize}
        fill={accent}
        textAnchor="middle"
      >
        {count}/{input.participants.length}
      </text>
    </MeasuredSvgText>
  );
}
