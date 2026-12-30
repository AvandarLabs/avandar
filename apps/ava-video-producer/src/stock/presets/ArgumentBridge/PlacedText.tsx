import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { CENTER_X } from "./argumentLayout.constants";
import type { PlacedLabel } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Props = { label: Readonly<PlacedLabel>; color?: string };

/** One measured label at its place in the middle column. */
export function PlacedText({
  label: { fitted, y },
  color,
}: Readonly<Props>): ReactNode {
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x: CENTER_X, y }}
      color={color}
    />
  );
}
