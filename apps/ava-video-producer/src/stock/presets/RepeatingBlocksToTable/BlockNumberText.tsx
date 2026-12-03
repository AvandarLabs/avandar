import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericBlockNumberText } from "./GenericBlockNumberText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  index: number;
  x: number;
  y: number;
};

function _shiftRawSlot(
  baseSlot: ReturnType<typeof useStockRawTextSlot>,
  x: number,
  y: number,
): ReturnType<typeof useStockRawTextSlot> {
  const deltaY = y - baseSlot.y;
  return {
    ...baseSlot,
    x,
    y,
    availableBounds: baseSlot.availableBounds
      ? { ...baseSlot.availableBounds, y: baseSlot.availableBounds.y + deltaY }
      : undefined,
  };
}

/**
 * Paints one optional block ordinal number through its checked raw slot,
 * shifting vertical bounds to the current pose while keeping Classic markup
 * verbatim.
 */
export function BlockNumberText(props: Readonly<Props>): ReactNode {
  const { slotId, index, x, y } = props;
  const smallCaption =
    GraphicThemeHooks.useGraphicTokens().text.graphic.smallCaption;
  const shiftedSlot = _shiftRawSlot(useStockRawTextSlot(slotId), x, y);
  const measured = getStockTextLayoutFromSlot(shiftedSlot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile === "classic") {
    return (
      <text
        data-block-number={index + 1}
        x={x}
        y={y}
        fill={smallCaption.color}
        fontFamily={smallCaption.fontFamily}
        fontWeight={smallCaption.fontWeight}
        fontSize={smallCaption.fontSize}
      >
        {index + 1}
      </text>
    );
  }
  return (
    <GenericBlockNumberText
      slot={shiftedSlot}
      index={index}
      x={x}
      y={y}
      color={smallCaption.color}
      style={measured.value.style}
      run={measured.value.layout.lines[0]?.run}
    />
  );
}
