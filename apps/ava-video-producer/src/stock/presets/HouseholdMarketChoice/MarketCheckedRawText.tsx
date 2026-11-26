import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { ClassicMarketRawText } from "./ClassicMarketRawText";
import { GenericMarketRawText } from "./GenericMarketRawText";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  x?: number;
  y?: number;
  fill: string;
  dataTotal?: number;
  dataRetainedCredits?: number;
  classicOrder?: "default" | "tender";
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

function _measureCheckedRawSlot(
  slot: SingleLineTextSlot,
  liveText: string,
): Extract<
  ReturnType<typeof getStockTextLayoutFromSlot>,
  { ok: true }
>["value"] {
  const checked = getStockTextLayoutFromSlot(slot);
  if (!checked.ok) {
    throw new Error(_formatIssues(checked.issues));
  }
  if (liveText === slot.text) {
    return checked.value;
  }
  const liveMeasured = getStockTextLayoutFromSlot({
    ...slot,
    text: liveText,
    envelopeTexts: undefined,
  });
  if (!liveMeasured.ok) {
    throw new Error(_formatIssues(liveMeasured.issues));
  }
  return liveMeasured.value;
}

/**
 * Paints one checked single-line `household-market-choice` numeric readout
 * while preserving exact Classic SVG attributes and attribute ordering.
 */
export function MarketCheckedRawText({
  slotId,
  text,
  x,
  y,
  fill,
  dataTotal,
  dataRetainedCredits,
  classicOrder = "default",
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const liveText = text ?? slot.text;
  const measured = _measureCheckedRawSlot(slot, liveText);
  const drawX = x ?? slot.x;
  const drawY = y ?? slot.y;
  if (measured.profile === "generic") {
    return (
      <GenericMarketRawText
        slot={slot}
        liveText={liveText}
        x={drawX}
        y={drawY}
        fill={fill}
        dataTotal={dataTotal}
        dataRetainedCredits={dataRetainedCredits}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
      />
    );
  }
  return (
    <ClassicMarketRawText
      slot={slot}
      liveText={liveText}
      x={drawX}
      y={drawY}
      fill={fill}
      dataTotal={dataTotal}
      dataRetainedCredits={dataRetainedCredits}
      classicOrder={classicOrder}
    />
  );
}
