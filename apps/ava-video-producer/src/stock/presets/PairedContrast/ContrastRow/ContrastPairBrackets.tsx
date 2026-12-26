import { DrawPath } from "../../../graphics-common/DrawPath";
import type { useContrastRowPresentation } from "./useContrastRowPresentation";
import type { ReactNode } from "react";

type Props = {
  rowId: string;
  frame: number;
  presentation: ReturnType<typeof useContrastRowPresentation>;
};

/** Draws the two brackets around ContrastRow's paired alternatives. */
export function ContrastPairBrackets({
  rowId,
  frame,
  presentation: { y, stagger, tokens },
}: Readonly<Props>): ReactNode {
  return (
    <g data-pair-bracket={rowId}>
      <DrawPath
        d={`M388 ${y - 24} H404 V${y + 62} H388 M572 ${y - 24} H556 V${y + 62} H572`}
        frame={frame}
        at={42 + stagger}
        color={tokens.color.line}
      />
    </g>
  );
}
