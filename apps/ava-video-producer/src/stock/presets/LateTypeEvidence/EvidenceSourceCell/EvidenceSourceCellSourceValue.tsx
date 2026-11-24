import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../../primitives/StockRect";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { EvidenceGeometry } from "../EvidenceGeometry";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../LateTypeEvidence.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  index: number;
  frame: number;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  value: Readonly<ParentProps>["input"]["values"][number];
  isLate: boolean;
  arrival: number;
  y: number;
  index: number;
};

/** Renders the evidence source cell source value in authored paint order. */
export function EvidenceSourceCellSourceValue(
  options: Readonly<Props>,
): ReactNode {
  const slot = useStockRawTextSlot(`values.${options.index}.source`);
  const cell = EvidenceGeometry.cell(options.index);
  const delta = options.y - cell.y;
  const context = {
    ...slot,
    y: slot.y + delta,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, y: slot.availableBounds.y + delta }
      : undefined,
  };
  return (
    <g
      data-source-value={options.value}
      data-original-value={
        options.input.showOriginalStrings ? options.value : undefined
      }
      opacity={options.arrival}
    >
      <StockRect
        data-late-cell={options.isLate ? "" : undefined}
        x={cell.x}
        y={options.y}
        width={cell.width}
        height={cell.height}
        fill="none"
        stroke={
          options.isLate
            ? options.tokens.color.highlight
            : options.tokens.color.line
        }
      />
      <LiteralDataText
        value={options.value}
        x={cell.textX}
        y={context.y}
        slotContext={context}
      />
    </g>
  );
}
