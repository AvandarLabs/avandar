import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyShape } from "../CustodyShape";
import { useCustodyLine } from "../useCustodyLine";
import { useGuideOpacity } from "../useGuideOpacity";
import type { StopPlace } from "../getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { y: number; stops: readonly StopPlace[] };

/** Half the length of the solid stretch a container stands on at a stop. */
const PORT_REACH = 20;

/**
 * The rail a container rides on: dashed between the stops, and solid where it
 * stands at one. It is drawn as a guide, fainter than anything on it.
 */
export function LaneTrack({ y, stops }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useCustodyLine("rail");
  const opacity = useGuideOpacity();
  return (
    <g data-rail opacity={opacity}>
      {stops.slice(1).map(({ x }, index) => {
        const from = stops[index].x + PORT_REACH;
        return (
          <CustodyShape
            key={x}
            shape={{ kind: "path", d: `M${from} ${y} H${x - PORT_REACH}` }}
            stroke={tokens.color.textMuted}
            strokeWidth={line}
            strokeDasharray={atomic.dash.spaced.join(" ")}
          />
        );
      })}
      {stops.map(({ x }) => {
        return (
          <CustodyShape
            key={x}
            shape={{
              kind: "path",
              d: `M${x - PORT_REACH} ${y} H${x + PORT_REACH}`,
            }}
            stroke={tokens.color.textMuted}
            strokeWidth={line}
          />
        );
      })}
    </g>
  );
}
