import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useQuietFill } from "./useQuietFill";
import { useSettledStroke } from "./useSettledStroke";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  piece: ReturnType<typeof getWorkPartitionFromInput>[number];
  color: string;
  parentLabel: string;
  /** The frame its own cut is complete. */
  sealedAt: number;
  separation: number;
};

/** The tint of a piece, before the theme's tint strength. */
const PIECE_TINT = 0.28;
/** The tint of a piece stands before the next cut is complete. */
const MOST_TINT_FRAMES = 6;

function _getTintOpacity({
  frame,
  sealedAt,
  motion: { chip, reveal },
}: Readonly<{ frame: number; sealedAt: number; motion: VideoMotion }>): number {
  return getSteadyProgress({
    frame,
    // The tint shows on the very frame its cut is complete.
    from: sealedAt - 1,
    to: sealedAt + Math.min(chip, MOST_TINT_FRAMES),
    easing: reveal.easing,
  });
}

/** Where a piece is while the gutters open. */
function _getBox({
  piece: { x, y, width, height, shiftX, shiftY },
  separation,
}: Readonly<Pick<Props, "piece" | "separation">>) {
  return {
    x: x + shiftX * separation,
    y: y + shiftY * separation,
    width,
    height,
  };
}

/** A piece of the slab from the moment it is cut out, at its exact share. */
export function WorkPiece({
  frame,
  piece,
  color,
  parentLabel,
  sealedAt,
  separation,
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const quietFill = useQuietFill();
  const strokeWidth = useSettledStroke();
  if (frame < sealedAt) {
    return undefined;
  }
  const box = _getBox({ piece, separation });
  return (
    <g
      data-piece={piece.id}
      data-x={box.x}
      data-y={box.y}
      data-width={box.width}
      data-height={box.height}
    >
      {separation > 0 ? <rect {...box} {...quietFill} /> : undefined}
      <g opacity={_getTintOpacity({ frame, sealedAt, motion })}>
        <SteadyRect
          data-piece-id={piece.id}
          data-parent={parentLabel}
          {...box}
          fill={color}
          fillOpacity={wash(PIECE_TINT)}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeOpacity={alpha.ghost * separation}
        />
      </g>
    </g>
  );
}
