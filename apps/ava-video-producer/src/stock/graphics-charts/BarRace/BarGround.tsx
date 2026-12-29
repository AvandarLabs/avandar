import type { BarDrawing } from "./raceGeometry/getRaceDrawing/getRaceDrawing";
import type { ReactNode } from "react";

type Props = { id: string; drawing: BarDrawing };

/** Luminance value of the mask. It is never painted. */
const MASK_SHOWN = "white";

/** Declares the ground that belongs to one bar, which only it may paint. */
export function BarGround({
  id,
  drawing: { box, ground },
}: Readonly<Props>): ReactNode {
  return (
    <mask
      id={id}
      maskUnits="userSpaceOnUse"
      x={box.left}
      y={box.top}
      width={box.right - box.left}
      height={box.bottom - box.top}
    >
      <path
        d={ground
          .map(({ left, right, top, bottom }) => {
            return `M${left} ${top}H${right}V${bottom}H${left}Z`;
          })
          .join("")}
        fill={MASK_SHOWN}
      />
    </mask>
  );
}
