import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CardShape } from "./CardShape";
import { CARD } from "./feedbackCard.constants";
import type { FeedbackCard } from "./getFeedbackCardFromSchedule";
import type { ReactNode } from "react";

type Props = {
  card: FeedbackCard;
  accent: string;
  /** The round's name over the card, if the input shows it. */
  roundLabel: string | undefined;
};

/** The part of the card its copy stands in, and how the copy is set. */
const COPY = {
  y: 247,
  bottom: 312,
  width: 268,
  fontSize: 18,
  maxLines: 3,
} as const;
const COPY_INSET = 16;
/** The round's name, between its station's bracket and the card. */
const ROUND = {
  y: 208,
  bottom: 216,
  width: CARD.width,
  fontSize: 14,
  maxLines: 1,
  anchor: "middle",
} as const;
/** The one card that travels. It holds one copy at a time. */
export function FeedbackDraftCard({
  card,
  accent,
  roundLabel,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(corner.cell);
  const { x, roundIndex, copy } = card;
  const getFit = (field: string) => {
    return {
      slotId: `rounds.${roundIndex}.${field}`,
      fieldPath: ["rounds", roundIndex, field],
    };
  };
  const container = { left: x, radius, stroke: 1.5, ...CARD };
  return (
    <>
      {roundLabel === undefined ? undefined : (
        <LabelInRoom
          fit={getFit("label")}
          text={roundLabel}
          x={x + CARD.width / 2}
          {...ROUND}
          color={color.textMuted}
        />
      )}
      <g data-draft={copy.text} data-x={x}>
        <CardShape card={card} accent={accent} radius={radius} />
        <LabelInRoom
          fit={{ ...getFit(copy.field), container }}
          text={copy.text}
          x={x + COPY_INSET}
          {...COPY}
        />
      </g>
    </>
  );
}
