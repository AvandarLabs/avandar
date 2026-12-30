import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof SteadyRect>,
  "x" | "y" | "width" | "height" | "rx" | "strokeWidth"
> & {
  /** Which card it is. */
  name: string;
  box: TextFitContainer;
};

/** A card of either half: its fill and its edge. */
export function OutboxCard({
  name,
  box,
  ...paint
}: Readonly<Props>): ReactNode {
  return (
    <g data-card={name} data-card-edge={name}>
      <SteadyRect
        {...paint}
        strokeWidth={2 * box.stroke}
        x={box.left}
        y={box.top}
        width={box.width}
        height={box.height}
        rx={box.radius}
      />
    </g>
  );
}
