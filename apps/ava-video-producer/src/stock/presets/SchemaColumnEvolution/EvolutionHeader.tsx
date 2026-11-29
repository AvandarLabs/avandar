import { useContext } from "react";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { translateSchemaEvolutionSlot } from "./SchemaEvolutionTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; expansion: number; accent: string };

function _getHeaderSlot(
  slots: readonly TextSlot[] | undefined,
  slotId: string,
  x: number,
): CheckedWrappedTextSlotContext {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, slotId);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${slotId}`);
  }
  return translateSchemaEvolutionSlot({ ...slot, checked: true }, x, 162);
}

function _getHeaderSlots(slots: readonly TextSlot[] | undefined, x: number) {
  return {
    existing: _getHeaderSlot(slots, "fields.existingLabel", x + 310),
    added: _getHeaderSlot(slots, "fields.addedLabel", x + 535),
  };
}

/** The additional header opens from the retained field's seam. */
export function EvolutionHeader(props: Readonly<Props>): ReactNode {
  const { input, x, expansion, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const headerSlots = _getHeaderSlots(useContext(StockTextSlotsContext), x);
  return (
    <g>
      <StockRect
        data-original-header=""
        x={x}
        y={145}
        width={520}
        height={65}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <StockRect
        data-added-header=""
        x={x + 520}
        y={145}
        width={260 * expansion}
        height={65}
        fill={accent}
        fillOpacity={scales.wash(tokens.alpha.wash)}
        stroke={accent}
      />
      <LabelSlots
        labels={[[input.fields.existingLabel, x + 310, 162, 195, 12, 3]]}
        slotContexts={[headerSlots.existing]}
      />
      <g opacity={expansion}>
        <LabelSlots
          labels={[[input.fields.addedLabel, x + 535, 162, 230, 12, 3]]}
          slotContexts={[headerSlots.added]}
        />
      </g>
    </g>
  );
}
