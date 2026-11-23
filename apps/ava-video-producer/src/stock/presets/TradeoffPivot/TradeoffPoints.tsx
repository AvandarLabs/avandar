import { useContext } from "react";
import { FitText } from "../../primitives/FitText/FitText";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { TradeoffGeometry } from "./TradeoffGeometry";
import type { Input } from "./TradeoffPivot.schema";
import type { ReactNode } from "react";

type Props = {
  side: "gain" | "concession";
  points: Input["gains"];
  x: number;
  color: string;
};
/** Every authored point keeps the same fixed font and independent identity. */
export function TradeoffPoints({
  points,
  side,
  x,
  color,
}: Readonly<Props>): ReactNode {
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing tradeoff text slots");
  }
  return (
    <g>
      {points.map((point, index) => {
        const slot = getStockTextSlot(
          slots,
          `${side === "gain" ? "gains" : "concessions"}.${index}.label`,
        );
        if (slot.policy === "single-line") {
          throw new Error("Expected wrapped tradeoff point");
        }
        const label = {
          text: point.label,
          ...TradeoffGeometry.point(x, index),
          slotContext: { ...slot, checked: true as const },
        };
        return (
          <g key={point.id} data-point={point.id} aria-label={point.label}>
            <circle cx={x + 25} cy={271 + index * 72} r={3} fill={color} />
            <FitText {...label} breakLongWords normalizeWhitespace />
          </g>
        );
      })}
    </g>
  );
}
