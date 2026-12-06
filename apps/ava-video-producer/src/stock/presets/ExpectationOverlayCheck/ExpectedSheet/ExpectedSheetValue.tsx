import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StationLiteralValue } from "../StationLiteralValue";
import { ExpectedSheetShared } from "./ExpectedSheetShared";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  accent: string;
  top: number;
  opacity: number;
  scaleY: number;
};

/** Paints the expected value on the sliding or hinged sheet. */
export function ExpectedSheetValue({
  value,
  index,
  accent,
  top,
  opacity,
  scaleY,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g opacity={opacity}>
      {/* Stationary unfolding uses the settled height. Translation uses the
          projected height of the moving backdrop. */}
      <StationLiteralValue
        {...{ value, index }}
        x={15}
        y={24}
        field="expected"
        color={accent}
        scaleY={scaleY}
        offset={{ x: 510, y: top }}
        container={{
          left: 0,
          top: 0,
          width: ExpectedSheetShared.WIDTH,
          height: ExpectedSheetShared.HEIGHT,
          radius: scales.corner(ExpectedSheetShared.SHEET_CORNER),
          stroke: scales.stroke(stroke.default) / 2,
        }}
      />
    </g>
  );
}
