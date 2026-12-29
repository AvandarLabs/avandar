import { DrawPath } from "../../../graphics-common/DrawPath/DrawPath";
import type { useContrastRowPresentation } from "./useContrastRowPresentation";
import type { ReactNode } from "react";

type Props = {
  rowId: string;
  frame: number;
  presentation: ReturnType<typeof useContrastRowPresentation>;
};

/**
 * Draws the two brackets around ContrastRow's paired alternatives in the
 * bracket box the shared layout reserved, clear of the focus band and
 * of neighbouring brackets. The draw starts with the pair's own arrival
 * so both finish inside the reveal window.
 */
export function ContrastPairBrackets({
  rowId,
  frame,
  presentation: { layout, stagger, tokens },
}: Readonly<Props>): ReactNode {
  const { bracketTop, bracketBottom } = layout;
  return (
    <g data-pair-bracket={rowId}>
      <DrawPath
        d={`M388 ${bracketTop} H404 V${bracketBottom} H388 M572 ${bracketTop} H556 V${bracketBottom} H572`}
        frame={frame}
        at={36 + stagger}
        color={tokens.color.line}
      />
    </g>
  );
}
