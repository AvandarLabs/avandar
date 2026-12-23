import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SLAB } from "./foundationGeometry";
import type { FoundationPhases } from "./useFoundationPhases";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  accent: string;
  reveal: "join" | "uncover";
  phases: FoundationPhases;
};

/** How far each half stands off its place before the two set out. */
const HALF_TRAVEL = 50;
/** The widest outline that leaves the base's label and the closing gap free. */
const MAX_OUTLINE_WIDTH = 12;
/** Room a line of the base keeps to the stage's lower edge. */
const EDGE_ROOM = 2;

type Outline = Pick<
  ComponentProps<typeof SteadyShape>,
  "profile" | "stroke" | "strokeWidth"
>;

type Piece = {
  side: "left" | "right" | "continuous";
  x: number;
  width: number;
  offset: { x: number; y: number };
};

function _getPieces({
  reveal,
  join,
  lineReach,
}: Readonly<{
  reveal: Props["reveal"];
  join: number;
  lineReach: number;
}>): Piece[] {
  if (reveal === "uncover") {
    const depth =
      STOCK_TEXT_CANVAS.height - SLAB.y - SLAB.height - lineReach - EDGE_ROOM;
    return [
      {
        side: "continuous",
        x: SLAB.x,
        width: SLAB.width,
        offset: { x: 0, y: depth * (1 - join) },
      },
    ];
  }
  const travel = HALF_TRAVEL * (1 - join);
  const width = SLAB.width / 2;
  return [
    { side: "left", x: SLAB.x, width, offset: { x: -travel, y: 0 } },
    { side: "right", x: SLAB.x + width, width, offset: { x: travel, y: 0 } },
  ];
}

/** The base in place: one outline, and one lower edge across its width. */
function _drawWholeOutline({
  outline,
  edge,
}: Readonly<{ outline: Outline; edge: Outline }>): ReactNode {
  const bottom = SLAB.y + SLAB.height;
  const lowerEdge = `M${SLAB.x} ${bottom} H${SLAB.x + SLAB.width}`;
  return (
    <>
      <g data-foundation-border="whole">
        <SteadyShape shape={{ kind: "rect", ...SLAB }} {...outline} />
      </g>
      <g data-foundation-edge="true">
        <SteadyShape shape={{ kind: "path", d: lowerEdge }} {...edge} />
      </g>
    </>
  );
}

/** One blank piece, with a border of its own as long as it stands alone. */
function _drawPiece({
  piece: { side, x, width, offset },
  outline,
  isWhole,
  fill,
}: Readonly<{
  piece: Piece;
  outline: Outline;
  isWhole: boolean;
  fill: string;
}>): ReactNode {
  const box = { x, y: SLAB.y, width, height: SLAB.height };
  return (
    <g key={side} transform={`translate(${offset.x} ${offset.y})`}>
      <rect
        data-foundation-left={side === "left" ? true : undefined}
        data-foundation-right={side === "right" ? true : undefined}
        data-continuous-foundation={side === "continuous" ? true : undefined}
        {...box}
        // Halves that touch share a pixel edge instead of a soft seam.
        shapeRendering={isWhole ? "crispEdges" : undefined}
        fill={fill}
      />
      {isWhole ? undefined : (
        <g data-foundation-border={side}>
          <SteadyShape shape={{ kind: "rect", ...box }} {...outline} />
        </g>
      )}
    </g>
  );
}

/**
 * The base as two bordered halves that close their gap, or as one shape that
 * comes up whole. Once it is in place it has a single outline and one lower
 * edge across its full width, and nothing marks where the halves met.
 */
export function FoundationSlab({
  accent,
  reveal,
  phases,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const profile = tokens.sketch.shape;
  const outline = {
    profile,
    stroke: tokens.color.inactive,
    strokeWidth: Math.min(
      scales.stroke(tokens.stroke.default),
      MAX_OUTLINE_WIDTH,
    ),
  };
  const edge = {
    profile,
    stroke: accent,
    strokeWidth: scales.stroke(tokens.stroke.emphasis),
  };
  const isWhole = phases.join === 1;
  const lineReach = Math.max(edge.strokeWidth, outline.strokeWidth) / 2;
  return (
    <g opacity={phases.slab} data-foundation-slab={reveal}>
      {_getPieces({ reveal, join: phases.join, lineReach }).map((piece) => {
        const fill = tokens.color.elevated;
        return _drawPiece({ piece, outline, isWhole, fill });
      })}
      {isWhole ? _drawWholeOutline({ outline, edge }) : undefined}
    </g>
  );
}
