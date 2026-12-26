import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { SLAB } from "../foundationGeometry";
import type { FoundationOutline } from "./foundationSlab.types";
import type { ReactNode } from "react";

/** The base in place: one outline, and one lower edge across its width. */
export function FoundationWholeOutline({
  outline,
  edge,
}: Readonly<{
  outline: FoundationOutline;
  edge: FoundationOutline;
}>): ReactNode {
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
