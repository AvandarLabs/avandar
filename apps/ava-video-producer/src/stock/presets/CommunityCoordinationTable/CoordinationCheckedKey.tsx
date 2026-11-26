import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicCoordinationKey } from "./ClassicCoordinationKey";
import {
  GenericCoordinationKey,
  type CoordinationKeyDataAttribute,
} from "./GenericCoordinationKey";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  dataAttribute: CoordinationKeyDataAttribute;
  dataValue?: string;
  fill: string;
  x?: number;
  y?: number;
};

function _formatIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/**
 * Renders one checked coordination key or token ordinal while preserving exact
 * Classic SVG attributes and attribute ordering on legacy themes.
 */
export function CoordinationCheckedKey({
  slotId,
  dataAttribute,
  dataValue,
  fill,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  const drawX = x ?? slot.x;
  const drawY = y ?? slot.y;
  if (measured.value.profile === "generic") {
    return (
      <GenericCoordinationKey
        slot={slot}
        x={drawX}
        y={drawY}
        fill={fill}
        dataAttribute={dataAttribute}
        dataValue={dataValue}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <ClassicCoordinationKey
      text={slot.text}
      x={drawX}
      y={drawY}
      fill={fill}
      dataAttribute={dataAttribute}
      dataValue={dataValue}
      data={data}
    />
  );
}
