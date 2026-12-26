import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { NUMBER_BOX, VERTEX } from "./detailPlaces.constants";
import type { ReactNode } from "react";

type Point = { x: number; y: number };
type Props = { from: Point; to: Point; accent: string };

/** Where the line stops before the middle of the number. */
const STOP = NUMBER_BOX.halfHeight + 4;

/** The thin line from a point to a number that had no room beside it. */
export function VertexLeader({ from, to, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const width = Math.min(useCappedStroke("hairline"), VERTEX.line);
  const share = 1 - STOP / Math.hypot(to.x - from.x, to.y - from.y);
  return (
    <SteadyShape
      shape={{
        kind: "line",
        x1: from.x,
        y1: from.y,
        x2: from.x + share * (to.x - from.x),
        y2: from.y + share * (to.y - from.y),
      }}
      profile={sketch.shape}
      stroke={quiet}
      strokeWidth={width}
    />
  );
}
