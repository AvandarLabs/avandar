import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  COPY_CHIP_CORNER,
  translateWrappedPickerSlot,
} from "./GroupedValuePickerTextGeometry";
import type { ReactNode } from "react";

type CopyPose = {
  id: string;
  text: string;
  x: number;
  y: number;
  height: number;
  opacity: number;
};

type Props = {
  index: number;
  copy: CopyPose;
  accent: string;
};

/** Renders one checked moving value copy card at its frame-local pose. */
export function PickerValueCopyCard({
  index,
  copy,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slot = useStockWrappedTextSlot(`calculation.copies.${index}`);
  const translated = translateWrappedPickerSlot(slot, copy.x, copy.y);
  return (
    <g data-picker-copy={copy.id} opacity={copy.opacity}>
      <StockRect
        data-picker-copy-body={copy.id}
        x={copy.x - 3}
        y={copy.y - 14}
        width={copy.text === "∅" ? 20 : 134}
        height={copy.height}
        rx={scales.corner(COPY_CHIP_CORNER)}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <LabelSlots
        labels={[[copy.text, copy.x, copy.y, 128, 12, 2]]}
        slotContexts={[translated]}
      />
    </g>
  );
}
