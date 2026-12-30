import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHIP } from "./backfillPlaces.constants";
import { ChipNumber } from "./ChipNumber";
import { useFineStroke } from "./useFineStroke";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { Point } from "./backfillScene/dayColumnHelpers";
import type { ReactNode } from "react";

type Props = Point & {
  /** The number on it: its place in the authored list, from 1 on. */
  number: number;
  /** Whether the report was picked up since the earlier snapshot. */
  isLit: boolean;
  accent: string;
  fit: Pick<MeasuredSvgTextFit, "slotId" | "fieldPath">;
  /** What a chip stands for, for example its record. */
  mark: Readonly<Record<`data-${string}`, string>>;
};

/** A hand-drawn edge strays this far, so its box starts further in. */
const SKETCH_INSET = 1.25;
/** Rounder corners would leave no upright edge on a chip. */
const MOST_CORNER = 7.5;

/**
 * The numbered box of one report. It looks the same in the tray, in the air,
 * in its column and in the list, so a report can be found by its number.
 */
export function ReportChip({
  x,
  y,
  number,
  isLit,
  accent,
  fit,
  mark,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useFineStroke();
  const inset = sketch.box.roughness > 0 ? SKETCH_INSET : 0;
  const bounds = {
    x: x - CHIP.width / 2 + inset,
    y: y - CHIP.height / 2 + inset,
    width: CHIP.width - 2 * inset,
    height: CHIP.height - 2 * inset,
  };
  return (
    <g>
      <SteadyRect
        {...mark}
        {...{ ...bounds, strokeWidth }}
        rx={Math.min(scales.corner(corner.chip), MOST_CORNER)}
        fill={color.surface}
        stroke={isLit ? accent : quiet}
      />
      <ChipNumber {...{ x, y, number }} fit={{ ...fit, bounds }} />
    </g>
  );
}
