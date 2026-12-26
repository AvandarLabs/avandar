import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpineLiteral } from "../SpineLiteral";
import { type Props as SpineObservationSharedProps } from "./SpineObservationShared.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  observation: SpineObservationSharedProps["observation"];
  y: number;
  authoredIndex: number;
  card: TextFitContainer;
};

/** The observation's card with its own ID over the entity it names. */
export function ObservationCard({
  observation,
  y,
  authoredIndex,
  card,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <StockRect
        x={card.left}
        y={card.top}
        width={card.width}
        height={card.height}
        rx={card.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SpineLiteral
        slotId={`observations.${authoredIndex}.id`}
        fieldPath={["observations", authoredIndex, "id"]}
        container={card}
        value={observation.id}
        x={60}
        y={y + 14}
      />
      <SpineLiteral
        slotId={`observations.${authoredIndex}.entityId`}
        fieldPath={["observations", authoredIndex, "entityId"]}
        container={card}
        value={observation.entityId}
        x={60}
        y={y + 32}
      />
    </>
  );
}
