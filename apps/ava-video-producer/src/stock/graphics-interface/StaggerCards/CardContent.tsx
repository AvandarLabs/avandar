import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD_LABEL_SIZE, CARD_SIZE } from "./StaggerCards.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { CardCompletionData } from "./StaggerCards.types";
import type { ReactNode } from "react";

type Props = CardCompletionData;

const CARD_CLASSIC_REFERENCE = {
  ordinal: undefined,
  label: { fontId: "arial", fontSize: 26, width: 214 },
  detail: { fontId: "arial", fontSize: 16, width: 190 },
} as const;

type CardField = keyof typeof CARD_CLASSIC_REFERENCE;

function useCardContentFit(
  props: Readonly<Props>,
): (field: CardField) => TextFitHint {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const container = {
    left: props.x,
    top: props.y,
    ...CARD_SIZE,
    radius: props.shapes.corner(panel.radius),
    stroke: props.shapes.stroke(panel.strokeWidth) / 2,
  };
  const unsupportedGeometry = props.sketch.box.roughness
    ? ("rough-pill" as const)
    : undefined;
  return (field) => {
    const cardPath = ["cards", props.cardIndex];
    return {
      slotId: `cards.${props.cardIndex}.${field}`,
      fieldPath: field === "ordinal" ? cardPath : [...cardPath, field],
      classicReference: CARD_CLASSIC_REFERENCE[field],
      container,
      unsupportedGeometry,
    };
  };
}

/** Renders the card content layer for StaggerCards. */
export function CardContent(props: Readonly<Props>): ReactNode {
  const getFit = useCardContentFit(props);
  return (
    <>
      <Text
        role="pill"
        x={props.x + 239}
        y={props.y + 43}
        anchor="end"
        fit={getFit("ordinal")}
      >
        0{props.cardIndex + 1}
      </Text>
      <Text
        role="title"
        x={props.x + 22}
        y={props.y + 99}
        size={CARD_LABEL_SIZE}
        fit={getFit("label")}
      >
        {props.card.label}
      </Text>
      <Text
        role="secondary"
        x={props.x + 22}
        y={props.y + 130}
        fit={getFit("detail")}
      >
        {props.card.detail}
      </Text>
    </>
  );
}
