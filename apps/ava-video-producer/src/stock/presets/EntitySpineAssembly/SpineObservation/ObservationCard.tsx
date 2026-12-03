import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../../primitives/StockRect";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type Props as SpineObservationSharedProps } from "./SpineObservationShared.types";
import type { ReactNode } from "react";

type Props = {
  observation: SpineObservationSharedProps["observation"];
  originalIndex: number;
  y: number;
};

/** The observation's card with its own ID over the entity it names. */
export function ObservationCard({
  observation,
  originalIndex,
  y,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const idSlot = useStockRawTextSlot(`observations.${originalIndex}.id`);
  const entityIdSlot = useStockRawTextSlot(
    `observations.${originalIndex}.entityId`,
  );
  return (
    <>
      <StockRect
        x={50}
        y={y}
        width={340}
        height={54}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <LiteralDataText
        slotContext={idSlot}
        value={observation.id}
        x={60}
        y={y + 14}
      />
      <LiteralDataText
        slotContext={entityIdSlot}
        value={observation.entityId}
        x={60}
        y={y + 32}
      />
    </>
  );
}
