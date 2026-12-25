import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { READING_PLACES } from "./readingPlaces.constants";
import type { ReactNode } from "react";

type Props = { accent: string; bookId: string; x: number };

const { radiusX, radiusY, y } = READING_PLACES.table;
/** How far the handles of a quarter ellipse reach, of its radius. */
const HANDLE = 0.5523;

/** An ellipse around the origin, drawn as four curves. */
function _getEllipsePath(): string {
  const [reachX, reachY] = [radiusX * HANDLE, radiusY * HANDLE];
  return [
    `M${-radiusX} 0`,
    `C${-radiusX} ${-reachY} ${-reachX} ${-radiusY} 0 ${-radiusY}`,
    `C${reachX} ${-radiusY} ${radiusX} ${-reachY} ${radiusX} 0`,
    `C${radiusX} ${reachY} ${reachX} ${radiusY} 0 ${radiusY}`,
    `C${-reachX} ${radiusY} ${-radiusX} ${reachY} ${-radiusX} 0 Z`,
  ].join(" ");
}

/** The round table of one reading circle. */
export function ReadingTable({
  accent,
  bookId,
  x,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-reading-table={bookId} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: _getEllipsePath() }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={useQuietLineColor({ accent, on: "ground" })}
        strokeWidth={Math.min(useCappedStroke("default"), 3)}
      />
    </g>
  );
}
