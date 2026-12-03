import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBlocksCellPoseLabelBounds } from "../getRepeatingBlocksToTableTextSlots/getBlocksCellSlots";
import { getBlocksThemeMetrics } from "../RepeatingBlocksTextGeometry";
import type { CheckedWrappedTextSlotContext } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  blockIndex: number;
  fieldIndex: number;
  fieldLabel: string;
  valueText: string;
  x: number;
  y: number;
  width: number;
};

function _assertPreflightSlot(slot: CheckedWrappedTextSlotContext): void {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
}

function _createPoseCellSlot(
  baseSlot: CheckedWrappedTextSlotContext,
  pose: { x: number; y: number; width: number },
  labelY: number,
  metrics: ReturnType<typeof getBlocksThemeMetrics>,
): CheckedWrappedTextSlotContext {
  const positioned: CheckedWrappedTextSlotContext = {
    ...baseSlot,
    x: pose.x + 10,
    y: labelY,
    width: pose.width - 20,
  };
  const poseBounds = getBlocksCellPoseLabelBounds(positioned, pose, metrics);
  if (pose.width !== baseSlot.width + 20) {
    _assertPreflightSlot(baseSlot);
    return { ...positioned, availableBounds: poseBounds };
  }
  const deltaX = positioned.x - baseSlot.x;
  const deltaY = positioned.y - baseSlot.y;
  const shiftedPreflight = baseSlot.availableBounds
    ? {
        ...baseSlot.availableBounds,
        x: baseSlot.availableBounds.x + deltaX,
        y: baseSlot.availableBounds.y + deltaY,
      }
    : undefined;
  return {
    ...positioned,
    availableBounds: shiftedPreflight
      ? getIntersectedStockBounds(poseBounds, shiftedPreflight)
      : poseBounds,
  };
}

/** Paints checked field and value labels inside one moving transfer cell. */
export function BlockCellLabels({
  blockIndex,
  fieldIndex,
  fieldLabel,
  valueText,
  x,
  y,
  width,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const metrics = getBlocksThemeMetrics(theme);
  const fieldBase = useStockWrappedTextSlot(
    `cells.${blockIndex}.${fieldIndex}.fieldLabel`,
  );
  const valueBase = useStockWrappedTextSlot(
    `cells.${blockIndex}.${fieldIndex}.value`,
  );
  const pose = { x, y, width };
  return (
    <LabelSlots
      labels={[
        [fieldLabel, x + 10, y - 30, width - 20, 12, 3],
        [valueText, x + 10, y + 25, width - 20, 12, 3],
      ]}
      slotContexts={[
        _createPoseCellSlot(fieldBase, pose, y - 30, metrics),
        _createPoseCellSlot(valueBase, pose, y + 25, metrics),
      ]}
    />
  );
}
