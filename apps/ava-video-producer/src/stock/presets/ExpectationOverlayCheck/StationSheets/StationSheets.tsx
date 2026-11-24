import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpectationGeometry } from "../ExpectationGeometry";
import { ExpectedSheet } from "../ExpectedSheet/ExpectedSheet";
import { ObservedValue } from "./ObservedValue";
import type { Input } from "../ExpectationOverlayCheck.schema";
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
