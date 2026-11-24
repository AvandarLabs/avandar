import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpectationGeometry } from "./ExpectationGeometry";
import { ExpectedSheet } from "./ExpectedSheet/ExpectedSheet";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  y: number;
  frame: number;
  input: Input;
  state: string;
  accent: string;
};
/**
 * Aligned sheets preserve complete literal values and an empty missing slot.
 */
export function StationSheets({
  item,
  index,
  y,
  frame,
  input,
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      <StockRect
        data-observed-slot={item.id}
        x={ExpectationGeometry.observed.x}
        y={y + ExpectationGeometry.observed.offsetY}
        width={ExpectationGeometry.observed.width}
        height={ExpectationGeometry.observed.height}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeDasharray={
          item.observed === null ? tokens.dash.placeholder.join(" ") : undefined
        }
      />
      {item.observed !== null ? (
        <ObservedValue value={item.observed} index={index} />
      ) : undefined}
      <ExpectedSheet
        index={index}
        frame={frame}
        y={y}
        input={input}
        item={item}
        state={state}
        accent={accent}
      />
    </g>
  );
}

function ObservedValue({
  value,
  index,
}: Readonly<{ value: string; index: number }>): ReactNode {
  const slot = useStockRawTextSlot(`tests.${index}.observed`);
  return (
    <LiteralDataText value={value} x={slot.x} y={slot.y} slotContext={slot} />
  );
}
