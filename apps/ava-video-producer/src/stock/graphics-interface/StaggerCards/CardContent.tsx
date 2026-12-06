import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CardText } from "./CardText";
import { CARD_LABEL_SIZE, CARD_SIZE } from "./StaggerCards.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { CardCompletionData } from "./StaggerCards.types";
import type { ReactNode } from "react";

type Props = Pick<
  CardCompletionData,
  "x" | "y" | "shapes" | "sketch" | "cardIndex" | "frame" | "card"
>;

const CARD_CLASSIC_REFERENCE = {
  ordinal: undefined,
  label: { fontId: "arial", fontSize: 26, width: 214 },
  detail: { fontId: "arial", fontSize: 16, width: 190 },
} as const;

type CardField = keyof typeof CARD_CLASSIC_REFERENCE;

function useCardContentFit({
  x,
  y,
  shapes,
  sketch,
  cardIndex,
}: Readonly<Pick<Props, "x" | "y" | "shapes" | "sketch" | "cardIndex">>): (
  field: CardField,
) => TextFitHint {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const container = {
    left: x,
    top: y,
    ...CARD_SIZE,
    radius: shapes.corner(panel.radius),
    stroke: shapes.stroke(panel.strokeWidth) / 2,
  };
  const unsupportedGeometry = sketch.box.roughness
    ? ("rough-pill" as const)
    : undefined;
  return (field) => {
    const cardPath = ["cards", cardIndex];
    return {
      slotId: `cards.${cardIndex}.${field}`,
      fieldPath: field === "ordinal" ? cardPath : [...cardPath, field],
      classicReference: CARD_CLASSIC_REFERENCE[field],
      container,
      unsupportedGeometry,
    };
  };
}

/** Renders the card content layer for StaggerCards. */
export function CardContent({
  x,
  y,
  shapes,
  sketch,
  cardIndex,
  frame,
  card,
}: Readonly<Props>): ReactNode {
  const getFit = useCardContentFit({ x, y, shapes, sketch, cardIndex });
  const arrival = { frame, index: cardIndex };
  return (
    <>
      <CardText
        {...arrival}
        role="pill"
        x={x + 239}
        y={y + 43}
        anchor="end"
        fit={getFit("ordinal")}
      >
        {`0${cardIndex + 1}`}
      </CardText>
      <CardText
        {...arrival}
        role="title"
        x={x + 22}
        y={y + 99}
        size={CARD_LABEL_SIZE}
        fit={getFit("label")}
      >
        {card.label}
      </CardText>
      <CardText
        {...arrival}
        role="secondary"
        x={x + 22}
        y={y + 130}
        fit={getFit("detail")}
      >
        {card.detail}
      </CardText>
    </>
  );
}
