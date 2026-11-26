import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  liveText: string;
  x: number;
  y: number;
  fill: string;
  dataTotal?: number;
  dataRetainedCredits?: number;
  classicOrder: "default" | "tender";
};

/** Paints Classic SVG numeric `<text>` with frozen attribute ordering. */
export function ClassicMarketRawText({
  slot,
  liveText,
  x,
  y,
  fill,
  dataTotal,
  dataRetainedCredits,
  classicOrder,
}: Readonly<Props>): ReactNode {
  if (classicOrder === "tender") {
    return (
      <text
        x={x}
        y={y}
        fontFamily={slot.role.fontFamily}
        fontWeight={slot.role.fontWeight}
        fontSize={slot.role.fontSize}
        fill={fill}
        textAnchor={slot.anchor}
      >
        {liveText}
      </text>
    );
  }
  return (
    <text
      data-total={dataTotal}
      data-retained-credits={dataRetainedCredits}
      x={x}
      y={y}
      textAnchor={slot.anchor}
      fill={fill}
      fontFamily={slot.role.fontFamily}
      fontWeight={slot.role.fontWeight}
      fontSize={slot.role.fontSize}
    >
      {liveText}
    </text>
  );
}
