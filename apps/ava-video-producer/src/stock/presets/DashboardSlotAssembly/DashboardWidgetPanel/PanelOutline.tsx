import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import type { ReactNode } from "react";

type PanelBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  stroke: string;
  strokeWidth: number;
};

/** The outline of a panel, kept inside its box however wide it is. */
export function PanelOutline({
  panel,
  rough,
}: Readonly<{
  panel: Readonly<PanelBox>;
  rough: boolean;
}>): ReactNode {
  const inset = panel.strokeWidth / 2 + (rough ? 1.5 : 0);
  return (
    <SteadyRect
      x={panel.x + inset}
      y={panel.y + inset}
      width={panel.width - 2 * inset}
      height={panel.height - 2 * inset}
      rx={Math.max(0, panel.rx - inset)}
      fill="none"
      stroke={panel.stroke}
      strokeWidth={panel.strokeWidth}
    />
  );
}
