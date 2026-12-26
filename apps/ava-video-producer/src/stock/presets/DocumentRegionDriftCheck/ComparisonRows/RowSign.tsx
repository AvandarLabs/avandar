import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCellBox, SIGN } from "./comparisonRows.constants";
import type { RowName } from "../driftLayout.constants";
import type { ReactNode } from "react";

type Props = { row: RowName; isEqual: boolean; color: string };

const EQUAL_LINES = ["M-6 -3.5 H6", "M-6 3.5 H6"];
const CROSSING_LINE = "M-4 8 L4 -8";

/** Whether the two cells of a row are equal, as a sign between them. */
export function RowSign({ row, isEqual, color }: Readonly<Props>): ReactNode {
  const { sketch, color: colors } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const ink = useCardLineInk("surface");
  // A sign this small drawn by hand could no longer be told from the other.
  const profile = { ...sketch.shape, roughness: 0 };
  const { y, height } = getCellBox({ row, side: "saved" });
  const lines = isEqual ? EQUAL_LINES : [...EQUAL_LINES, CROSSING_LINE];
  return (
    <g transform={`translate(${SIGN.x} ${y + height / 2})`}>
      <SketchedShape
        shape={{ kind: "circle", cx: 0, cy: 0, r: SIGN.r }}
        {...{ profile, strokeWidth }}
        fill={colors.surface}
        stroke={color}
      />
      <g data-row-sign={row}>
        {lines.map((d) => {
          return (
            <SketchedShape
              key={d}
              shape={{ kind: "path", d }}
              {...{ profile, strokeWidth }}
              stroke={ink}
              fill="none"
            />
          );
        })}
      </g>
    </g>
  );
}
