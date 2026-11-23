import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import type { CardCompletionData } from "./StaggerCards.types";
import type { ReactNode } from "react";

type Props = CardCompletionData;

/** Renders the card content layer for StaggerCards. */
export function CardContent(props: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(props.textSlots, `cards.${props.cardIndex}.number`)}
        role="pill"
      >
        0{props.cardIndex + 1}
      </ChartText>
      <ChartText
        slot={getChartSlot(props.textSlots, `cards.${props.cardIndex}.label`)}
        role="title"
      >
        {props.card.label}
      </ChartText>
      <ChartText
        slot={getChartSlot(props.textSlots, `cards.${props.cardIndex}.detail`)}
        role="secondary"
      >
        {props.card.detail}
      </ChartText>
    </>
  );
}
