import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FEET } from "../shopLayout/shopLayout.constants";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ReactNode } from "react";

/** The middle of the line everybody stands on, just under their feet. */
const FLOOR = FEET + 5;

/** One path for all boards, and for the two legs under the lowest. */
function _getShelfPath({ left, right, boards }: ShopLayout["shelf"]): string {
  const lowest = boards[boards.length - 1];
  return [
    ...boards.map((board) => {
      return `M${left} ${board} H${right}`;
    }),
    `M${left + 6} ${lowest} V${FLOOR}`,
    `M${right - 6} ${lowest} V${FLOOR}`,
  ].join(" ");
}

/** The floor, and the shelf with a board under each row, open at both ends. */
export function ShelfStructure({
  shelf,
}: Readonly<Pick<ShopLayout, "shelf">>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, boards } = shelf;
  const line = {
    profile: tokens.sketch.shape,
    stroke: tokens.color.line,
    strokeWidth: Math.min(4, scales.stroke(tokens.stroke.emphasis)),
    fill: "none",
  };
  return (
    <g>
      <SteadyShape shape={{ kind: "path", d: `M42 ${FLOOR} H918` }} {...line} />
      <rect
        data-shelf-back
        x={left}
        y={boards[0]}
        width={right - left}
        height={boards[boards.length - 1] - boards[0]}
        fill={tokens.color.line}
        fillOpacity={tokens.alpha.ghost}
      />
      <SteadyShape
        data-shelf-boards
        shape={{ kind: "path", d: _getShelfPath(shelf) }}
        {...line}
      />
    </g>
  );
}
