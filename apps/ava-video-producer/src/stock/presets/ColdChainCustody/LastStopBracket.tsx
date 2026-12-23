import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyShape } from "./CustodyShape";
import { useCustodyLine } from "./useCustodyLine";
import type { CustodyLayout } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { place: CustodyLayout["bracket"] };

/** How far its ends reach down toward the tallies. */
const END = 4;

/**
 * Leads from the last stop's column down to the legend and spans it, so the
 * tallies read as counted there and not along the way.
 */
export function LastStopBracket({
  place: { x, top, y, left, right },
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useCustodyLine("bracket");
  return (
    <g data-last-stop-bracket>
      {[
        `M${left} ${y + END} V${y} H${right} V${y + END}`,
        `M${x} ${top} V${y}`,
      ].map((d) => {
        return (
          <CustodyShape
            key={d}
            shape={{ kind: "path", d }}
            stroke={tokens.color.textMuted}
            strokeWidth={line}
          />
        );
      })}
    </g>
  );
}
