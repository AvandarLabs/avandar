import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ChosenServiceAccess.schema";
import type { EntranceInk } from "../useEntranceInks/useEntranceInks";
import type { ReactNode } from "react";

type Props = {
  service: Input["services"][number];
  x: number;
  ink: EntranceInk;
};

/** A roof and a drop, around the middle of the door. */
const OUTLINES = {
  shelter: "M-18 186 L0 170 L18 186",
  water: "M0 165 Q-20 189 0 192 Q20 189 0 165",
} as const;

/** The sign over a door that says what kind of service is behind it. */
export function ServiceSymbol({
  service: { id, symbol },
  x,
  ink: { color, opacity, strokeWidth },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-symbol={id} transform={`translate(${x} 0)`}>
      {symbol === "information" ? (
        <g fill={color} fillOpacity={opacity}>
          <circle cx={0} cy={171} r={2.5} />
          <rect x={-1.5} y={177} width={3} height={14} />
        </g>
      ) : (
        <SteadyShape
          shape={{ kind: "path", d: OUTLINES[symbol] }}
          profile={sketch.shape}
          fill="none"
          stroke={color}
          strokeOpacity={opacity}
          strokeWidth={strokeWidth}
        />
      )}
    </g>
  );
}
