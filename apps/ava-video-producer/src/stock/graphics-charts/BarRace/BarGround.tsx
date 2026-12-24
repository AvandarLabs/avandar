import type { BarDrawing } from "./raceGeometry/getRaceDrawing";
import type { RaceShape } from "./raceGeometry/raceGeometry.types";
import type { ReactNode } from "react";

type Props = { id: string; drawing: BarDrawing };

/** Luminance values of the mask. Neither one is ever painted. */
const MASK_SHOWN = "white";
const MASK_HIDDEN = "black";

function _getPathFromShapes(shapes: readonly RaceShape[]): string {
  return shapes
    .map((shape) => {
      const corners = shape.map(({ x, y }) => {
        return `${x} ${y}`;
      });
      return `M${corners.join("L")}Z`;
    })
    .join("");
}

/**
 * Declares the ground that belongs to one bar: its own stripe, without the
 * gaps in which other bars' leaders pass.
 */
export function BarGround({ id, drawing }: Readonly<Props>): ReactNode {
  const { box, stripe, gaps } = drawing;
  return (
    <mask
      id={id}
      maskUnits="userSpaceOnUse"
      x={box.left}
      y={box.top}
      width={box.right - box.left}
      height={box.bottom - box.top}
    >
      <path d={_getPathFromShapes([stripe])} fill={MASK_SHOWN} />
      <path d={_getPathFromShapes(gaps)} fill={MASK_HIDDEN} />
    </mask>
  );
}
