import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Room } from "./observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  room: Room;
  accent: string;
  /** Heads and names stand out from the cells. An empty card has no fill. */
  tone: "surface" | "elevated" | "empty";
  [data: `data-${string}`]: string | undefined;
};

/** One card of a table, with quiet lines around it. */
export function TableCard({
  room: { x, width, top, bottom },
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
      fill={tone === "empty" ? "none" : color[tone]}
    />
  );
}
