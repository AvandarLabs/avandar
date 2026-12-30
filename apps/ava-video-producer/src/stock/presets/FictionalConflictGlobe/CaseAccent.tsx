import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCaseCross } from "./useCaseCross";
import type { ReactNode } from "react";

type Props = {
  id: string;
  x: number;
  y: number;
  /** How strongly the case is accented, from 0 to 1. */
  accent: number;
};

/**
 * The accent on the mark of one case. It is painted over the marks of all
 * cases, so another case at the same place never covers it.
 */
export function CaseAccent({ id, x, y, accent }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const cross = useCaseCross({ x, y });
  return (
    <g data-accented={id} opacity={accent}>
      <SteadyShape
        {...cross}
        stroke={color.highlight}
        strokeWidth={cross.strokeWidth + 1}
      />
    </g>
  );
}
