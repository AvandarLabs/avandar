import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  width: number;
  top: number;
  bottom: number;
  accent: string;
  /** Heads and names of rows stand out from the cells. */
  tone: "surface" | "elevated";
  [data: `data-${string}`]: string;
};

/** One field of the table's grid, with quiet lines around it. */
export function TableCard({
  x,
  width,
  top,
  bottom,
  accent,
  tone,
  ...data
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  return (
    <SteadyRect
      {...data}
      {...{ x, y: top, width, height: bottom - top, stroke, strokeWidth }}
      fill={color[tone]}
    />
  );
}
