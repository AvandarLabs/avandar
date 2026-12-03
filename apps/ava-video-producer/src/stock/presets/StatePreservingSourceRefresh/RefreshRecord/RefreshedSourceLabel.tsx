import { useContext } from "react";
import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { getStockTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { translateWrappedRefreshSlot } from "../SourceRefreshTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  record: Input["records"][number];
  index: number;
  frame: number;
  accent: string;
};

type Props = {
  record: Readonly<ParentProps>["record"];
  index: number;
  frame: Readonly<ParentProps>["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  source: Readonly<ParentProps>["input"]["sourceRows"][number] | undefined;
  y: number;
  refresh: number;
  isChanged: boolean;
};

function _getSourceSlideSlot(
  slots: readonly TextSlot[],
  index: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const slot = getStockTextSlot(slots, `records.${index}.sourceLabel`);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot records.${index}.sourceLabel`);
  }
  return translateWrappedRefreshSlot({ ...slot, checked: true }, y);
}

/** Renders the refreshed source label in authored paint order. */
export function RefreshedSourceLabel(options: Readonly<Props>): ReactNode {
  const slots = useContext(StockTextSlotsContext) ?? [];
  const idSlot = useStockRawTextSlot(`records.${options.index}.id`);
  const labelSlot = useStockWrappedTextSlot(`records.${options.index}.label`);
  const slideY = Motion.mix({
    t: options.refresh,
    from: options.y + 61,
    to: options.y + 22,
  });
  return (
    <>
      <LiteralDataText
        value={options.record.id}
        x={65}
        y={options.y + 28}
        slotContext={idSlot}
      />
      <g
        opacity={options.source && options.isChanged ? 1 - options.refresh : 1}
      >
        <LabelSlots
          labels={[[options.record.label, 220, options.y + 22, 350, 12, 1]]}
          slotContexts={[labelSlot]}
        />
      </g>
      {options.source && options.isChanged && options.frame >= 51 ? (
        <g opacity={options.motion.reveal(options.frame, 51)}>
          <LabelSlots
            labels={[[options.source.label, 220, slideY, 350, 12, 1]]}
            slotContexts={[_getSourceSlideSlot(slots, options.index, slideY)]}
          />
        </g>
      ) : null}
    </>
  );
}
