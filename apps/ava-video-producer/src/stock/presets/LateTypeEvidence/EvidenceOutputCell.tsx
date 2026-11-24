import { Motion } from "../../../motion";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceGeometry } from "./EvidenceGeometry";
import { TRANSFER_CUE } from "./evidenceTiming";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  background: string;
};
/** Frames a value takes to transfer into the output column. */
const TRANSFER_FRAMES = EvidenceGeometry.transferFrames;
/**
 * Intact strings travel into retained output slots under either type policy.
 */
export function EvidenceOutputCell({
  input,
  index,
  frame,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { value, x, y, slot, cell, context } = useEvidenceOutputPlacement({
    input,
    index,
    frame,
  });
  return frame >= TRANSFER_CUE ? (
    <g data-output-value={value} x={x} y={y + 26}>
      <StockRect
        x={x - (cell.textX - cell.x)}
        y={y}
        width={cell.width}
        height={cell.height}
        fill={background}
        stroke={
          index === input.values.length - 1 ? tokens.color.highlight : accent
        }
      />
      <LiteralDataText value={value} x={x} y={slot.y} slotContext={context} />
    </g>
  ) : undefined;
}

function useEvidenceOutputPlacement({
  input,
  index,
  frame,
}: Pick<Props, "input" | "index" | "frame">) {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const value = input.values[index];
  const slot = useStockRawTextSlot(`values.${index}.output`);
  const cell = EvidenceGeometry.cell(index, true);
  const progress = Motion.ramp({
    frame,
    at: TRANSFER_CUE + index * motion.stagger.list,
    dur: motion.scale(TRANSFER_FRAMES),
    easing: motion.travel.easing,
  });
  const x = Motion.mix({
      t: progress,
      from: EvidenceGeometry.cell(index).textX,
      to: cell.textX,
    }),
    y = cell.y;
  const delta = x - cell.textX;
  const context = {
    ...slot,
    x,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, x: slot.availableBounds.x + delta }
      : undefined,
  };
  return { value, x, y, slot, cell, context };
}
