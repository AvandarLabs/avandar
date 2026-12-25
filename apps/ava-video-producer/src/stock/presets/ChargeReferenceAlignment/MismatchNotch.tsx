import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELLS, getRowTop, KEY_COLUMN, NOTCH } from "./chargePlaces";
import type { ReactNode } from "react";

type Props = { field: string; index: number };

/** How wide the mark beside the name of the field is. */
const KEY_MARK = { width: 4, clearance: 6 };

/** The open gap of a row that differs, and a mark beside the row's name. */
export function MismatchNotch({ field, index }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const top = getRowTop(index);
  const { x, width, height } = NOTCH;
  const y = top + (CELLS.height - height) / 2;
  return (
    <g>
      <rect
        x={KEY_COLUMN.x - KEY_MARK.clearance - KEY_MARK.width}
        y={top}
        width={KEY_MARK.width}
        height={CELLS.height}
        fill={color.highlight}
      />
      <g data-mismatch-notch={field}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${x} ${y} h${width} v${height} h${-width}`,
          }}
          profile={sketch.shape}
          fill="none"
          stroke={color.highlight}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
