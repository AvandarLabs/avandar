import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SLAB } from "../foundationGeometry";
import { FoundationPiece } from "./FoundationPiece";
import { FoundationWholeOutline } from "./FoundationWholeOutline";
import type { FoundationPhases } from "../useFoundationPhases";
import type { FoundationPieceShape } from "./foundationSlab.types";
import type { ReactNode } from "react";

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

function _getPieces({
  reveal,
  join,
  lineReach,
}: Readonly<{
  reveal: Props["reveal"];
  join: number;
  lineReach: number;
}>): FoundationPieceShape[] {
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
        return (
          <FoundationPiece
            key={piece.side}
            {...{ piece, outline, isWhole, fill }}
          />
        );
      })}
      {isWhole ? <FoundationWholeOutline {...{ outline, edge }} /> : undefined}
    </g>
  );
}
