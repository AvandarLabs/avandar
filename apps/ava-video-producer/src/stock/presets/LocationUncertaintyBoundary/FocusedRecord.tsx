import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECORD_ROWS } from "./mapPlaces";
import type { ReactNode } from "react";

type Props = { id: string; y: number; accent: string };

/** The mark of the explained record in the list. */
export function FocusedRecord({ id, y, accent }: Readonly<Props>): ReactNode {
  const { alpha, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-focused-record={id}
      x={RECORD_ROWS.x}
      y={y}
      width={370}
      height={25}
      rx={scales.corner(corner.chip)}
      fill={accent}
      fillOpacity={scales.wash(alpha.tint)}
      stroke={accent}
      strokeWidth={useCappedStroke("default")}
    />
  );
}
