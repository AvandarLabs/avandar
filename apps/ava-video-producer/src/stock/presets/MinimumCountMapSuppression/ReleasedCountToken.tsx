import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericReleasedCountToken } from "./GenericReleasedCountToken";
import { makeCountCopyPositionFromFrame } from "./makeCountCopyPositionFromFrame";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { makePublicCellsFromInput } from "./makePublicCellsFromInput";
import type { ReactNode } from "react";

type Props = {
  cell: ReturnType<typeof makePublicCellsFromInput>[number];
  frame: number;
  accent: string;
};

type ReleasedFramePose = {
  x: number;
  y: number;
  opacity: number;
};

function _getCheckedReleasedLayout(
  slot: ReturnType<typeof useStockRawTextSlot>,
  value: number | undefined,
): StockTextLayout {
  if (value !== undefined && slot.text !== String(value)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    const message = measured.issues
      .map((issue) => {
        return `${issue.item}/${issue.slotId}: ${issue.reason}`;
      })
      .join("\n");
    throw new Error(message);
  }
  return measured.value;
}

function _getReleasedFramePose(
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
  frame: number,
  index: number,
): ReleasedFramePose {
  const position = makeCountCopyPositionFromFrame({ motion, frame, index });
  const opacity = motion.ramp(
    frame,
    106 + index * motion.scaleStagger(2),
    motion.press.duration,
  );
  return { x: position.x, y: position.y, opacity };
}

/** Only permitted numeric copies travel between the local and released maps. */
export function ReleasedCountToken({
  cell,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slot = useStockRawTextSlot(`cells.${cell.index}.public.count`);
  const layout = _getCheckedReleasedLayout(slot, cell.value);
  const { x, y, opacity } = _getReleasedFramePose(motion, frame, cell.index);
  if (layout.profile === "generic" && cell.value !== undefined) {
    return (
      <GenericReleasedCountToken
        slot={slot}
        value={cell.value}
        x={x}
        y={y}
        fill={accent}
        opacity={opacity}
        style={layout.style}
        run={layout.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-released-count={cell.value}
      aria-label={String(cell.value)}
      x={x}
      y={y}
      fontFamily={tokens.text.graphic.value.fontFamily}
      fontWeight={tokens.text.graphic.value.fontWeight}
      fontSize={tokens.text.graphic.value.fontSize}
      fill={accent}
      textAnchor="middle"
      opacity={opacity}
    >
      {cell.value}
    </text>
  );
}
