import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useOneLineLabel, type OneLineRoom } from "./useOneLineLabel";
import type { ReactNode } from "react";

type Props = OneLineRoom & {
  /** The data text role's color by default. */
  color?: string;
};

/** A label that stays on one line and in its width under every theme. */
export function OneLineLabel({ color, ...room }: Readonly<Props>): ReactNode {
  return <PaintedFitText fitted={useOneLineLabel(room)} color={color} />;
}
