import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import type { CardCompletionData } from "./StaggerCards.types";
import type { ReactNode } from "react";

type Props = CardCompletionData;

/** Renders the card content layer for StaggerCards. */
export function CardContent({
  textSlots,
  cardIndex,
  card,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(textSlots, `cards.${cardIndex}.number`)}
        role="pill"
      >
        0{cardIndex + 1}
      </ChartText>
      <ChartText
        slot={getChartSlot(textSlots, `cards.${cardIndex}.label`)}
        role="title"
      >
        {card.label}
      </ChartText>
      <ChartText
        slot={getChartSlot(textSlots, `cards.${cardIndex}.detail`)}
        role="secondary"
      >
        {card.detail}
      </ChartText>
    </>
  );
}
