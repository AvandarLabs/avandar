import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BENCH } from "../getMaterialBoardFromInput";
import type { MaterialBoard } from "../getMaterialBoardFromInput";
import type { ReactNode } from "react";

type Props = { board: MaterialBoard; stroke: string; strokeWidth: number };

/** The second line of the rail under parts from outside. */
const RAIL = 5;
const ZONES = ["residue", "recycle", "assembled", "replacement"] as const;

/** A floor for the output, a double one for the rail, and walls for a bin. */
function _getZonePath({
  zone,
  board: { floor, halfZone, middles, pitch },
}: Readonly<{ zone: (typeof ZONES)[number]; board: MaterialBoard }>): string {
  const [left, right] = [middles[zone] - halfZone, middles[zone] + halfZone];
  const floorLine = `M${left} ${floor}H${right}`;
  if (zone === "assembled") {
    return floorLine;
  }
  if (zone === "replacement") {
    return `${floorLine}M${left} ${floor + RAIL}H${right}`;
  }
  const top = floor - pitch.y;
  return `M${left} ${top}V${floor}H${right}V${top}`;
}

/** The edge of the bench and every zone on it that is open from the start. */
export function OpenZones({ board, ...line }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { middles, halfZone } = board;
  const [left, right] = [
    middles.residue - halfZone,
    middles.replacement + halfZone,
  ];
  return (
    <g>
      <SteadyShape
        {...line}
        data-bench-edge="physical"
        profile={sketch.shape}
        fill="none"
        shape={{ kind: "path", d: `M${left} ${BENCH.edge}H${right}` }}
      />
      {ZONES.map((zone) => {
        return (
          <g key={zone} data-zone={zone}>
            <SteadyShape
              {...line}
              profile={sketch.shape}
              fill="none"
              shape={{ kind: "path", d: _getZonePath({ zone, board }) }}
            />
          </g>
        );
      })}
    </g>
  );
}
