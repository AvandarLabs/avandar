import { DrawPath } from "../../../graphics-common/DrawPath";
import type { useContrastRowPresentation } from "./useContrastRowPresentation";
import type { ReactNode } from "react";

type Props = {
  rowId: string;
  frame: number;
  presentation: ReturnType<typeof useContrastRowPresentation>;
};

/** Units the brackets keep outside the row ink at the inner edges. */
const BRACKET_PAD = 6;

/**
 * Draws the two brackets around ContrastRow's paired alternatives,
 * centred on the row ink the shared layout measured. The draw starts
 * with the pair's own arrival so both finish inside the reveal window.
 */
export function ContrastPairBrackets({
  rowId,
  frame,
  presentation: { layout, stagger, tokens },
}: Readonly<Props>): ReactNode {
  const top = layout.textTop - BRACKET_PAD;
  const bottom = layout.textBottom + BRACKET_PAD;
  return (
    <g data-pair-bracket={rowId}>
      <DrawPath
        d={`M388 ${top} H404 V${bottom} H388 M572 ${top} H556 V${bottom} H572`}
        frame={frame}
        at={36 + stagger}
        color={tokens.color.line}
      />
    </g>
  );
}
