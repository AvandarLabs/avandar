import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpectedSheet } from "./ExpectedSheet/ExpectedSheet";
import { StationLiteralValue } from "./StationLiteralValue";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  y: number;
  index: number;
  frame: number;
  input: Input;
  state: string;
  accent: string;
};
/**
 * Aligned sheets preserve complete literal values and an empty missing slot.
 */
export function StationSheets(props: Readonly<Props>): ReactNode {
  const { item, y, index } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const box = { x: 510, y: y + 22, width: 390, height: 35 };
  return (
    <g>
      {" "}
      <StockRect
        data-observed-slot={item.id}
        {...box}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeDasharray={
          item.observed === null ? tokens.dash.placeholder.join(" ") : undefined
        }
      />
      {item.observed !== null ? (
        <StationLiteralValue
          value={item.observed}
          x={525}
          y={y + 44}
          index={index}
          field="observed"
          container={{
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            radius: 0,
            stroke: 0.5,
          }}
        />
      ) : undefined}
      <ExpectedSheet {...props} />
    </g>
  );
}
