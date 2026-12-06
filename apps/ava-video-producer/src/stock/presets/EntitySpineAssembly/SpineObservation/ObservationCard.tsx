import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpineLiteral } from "../SpineLiteral";
import { type Props as SpineObservationSharedProps } from "./SpineObservationShared.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  observation: SpineObservationSharedProps["observation"];
  y: number;
  index: number;
  card: TextFitContainer;
};

/** The observation's card with its own ID over the entity it names. */
export function ObservationCard({
  observation,
  y,
  index,
  card,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <StockRect
        x={50}
        y={y}
        width={340}
        height={54}
        rx={card.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SpineLiteral
        slotId={`observations.${index}.id`}
        fieldPath={["observations", index, "id"]}
        container={card}
        value={observation.id}
        x={60}
        y={y + 14}
      />
      <SpineLiteral
        slotId={`observations.${index}.entityId`}
        fieldPath={["observations", index, "entityId"]}
        container={card}
        value={observation.entityId}
        x={60}
        y={y + 32}
      />
    </>
  );
}
