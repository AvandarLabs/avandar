import { Motion } from "../../../motion";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { getMixedColor } from "./drillPaints/getMixedColor";
import type { DrillPaints } from "./drillPaints/useDrillPaints";
import type { PlanBox } from "./drillPlan/drillPlan.types";
import type { ReactNode } from "react";

type Props = {
  box: PlanBox;
  paints: DrillPaints;
  /** How far its line has turned into the line of what is chosen. */
  marked: number;
  /** What it stands on. */
  on: "ground" | "surface";
  /** Whether that line is also as heavy as the one of a window. */
  isWindow?: boolean;
  corner?: "box" | "card";
  fill?: string;
  opacity?: number;
  [data: `data-${string}`]: string | undefined;
};

/** A compartment, a window or a card. One box for all it turns into. */
export function DrillBox({
  box: { x, y, width, height },
  paints: { accent, lines, thin, bold, isInset, corners },
  marked,
  on,
  isWindow = false,
  corner = "box",
  fill = "none",
  ...rest
}: Readonly<Props>): ReactNode {
  const strokeWidth = isWindow
    ? Motion.mix({ t: marked, from: thin, to: bold })
    : thin;
  const inset = isWindow && isInset ? (marked * strokeWidth) / 2 : 0;
  return (
    <SteadyRect
      {...rest}
      {...{ fill, strokeWidth }}
      x={x + inset}
      y={y + inset}
      width={width - 2 * inset}
      height={height - 2 * inset}
      rx={corners[corner]}
      stroke={getMixedColor({ from: lines[on], to: accent, share: marked })}
    />
  );
}
