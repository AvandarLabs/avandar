import { useContext } from "react";
import { FitText } from "../../primitives/FitText/FitText";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import {
  translateRawConflictSlot,
  translateWrappedConflictSlot,
} from "./FieldConflictTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  fieldIndex: number;
  sourceIndex: number;
  sourceLabel: string;
  value: string;
  labels: Input["labels"];
  x: number;
  top: number;
  isChosen: boolean;
  isResolved: boolean;
  progress: number;
};

function _getHeadingSlot(
  slots: readonly TextSlot[],
  prefix: string,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const slot = getStockTextSlot(slots, `${prefix}.heading`);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${prefix}.heading`);
  }
  return translateWrappedConflictSlot({ ...slot, checked: true }, x, y);
}

function _renderHeading(
  props: Readonly<Props>,
  slots: readonly TextSlot[],
  prefix: string,
): ReactNode {
  if (!props.isResolved || props.progress <= 0) {
    return undefined;
  }
  const x = props.x + 12;
  const y = props.top + 14;
  return (
    <g opacity={props.progress}>
      <FitText
        slotContext={_getHeadingSlot(slots, prefix, x, y)}
        text={props.isChosen ? props.labels.result : props.labels.alternatives}
        x={x}
        y={y}
        width={392}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}

/** Result or alternative headings stay attached to the actual source value. */
export function ConflictCandidateCopy(props: Readonly<Props>): ReactNode {
  const { fieldIndex, sourceIndex, sourceLabel, value, x, top } = props;
  const slots = useContext(StockTextSlotsContext) ?? [];
  const prefix = `fields.${fieldIndex}.candidates.${sourceIndex}`;
  const sourceSlot = translateWrappedConflictSlot(
    useStockWrappedTextSlot(`${prefix}.sourceLabel`),
    x + 12,
    top + 31,
  );
  const valueSlot = translateRawConflictSlot(
    useStockRawTextSlot(`${prefix}.value`),
    x + 12,
    top + 54,
  );
  return (
    <g>
      {_renderHeading(props, slots, prefix)}
      <FitText
        slotContext={sourceSlot}
        text={sourceLabel}
        x={x + 12}
        y={top + 31}
        width={392}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
      <LiteralDataText
        slotContext={valueSlot}
        value={value}
        x={x + 12}
        y={top + 54}
      />
    </g>
  );
}
