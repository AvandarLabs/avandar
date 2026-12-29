import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TriageKey } from "../TriageKey/TriageKey";
import { useOutcomeColor } from "../TriageKey/useOutcomeColor";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { row: TriagedRow; accent: string };

/**
 * The copy of a row's key that goes to the map or to a tray. The first key at
 * a point stays as it is. Every later one there joins it as one of the point's
 * keys once it lands, and its traveling copy is gone.
 */
export function TravelingKey({ row, accent }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const travel = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [],
  });
  const key = {
    index: row.index,
    at: row.key,
    ringColor: useOutcomeColor(accent)(row.outcome),
  };
  const hasJoined = row.hasLanded && row.representativeIndex !== row.index;
  return (
    <>
      <g data-moving-row-key={row.id} opacity={hasJoined ? 0 : 1}>
        <TriageKey
          {...key}
          travel={travel}
          slot="token"
          ringData={{ "data-row-token": row.id }}
        />
      </g>
      {hasJoined ? (
        <g data-point-key={row.id}>
          <TriageKey {...key} slot="seat" />
        </g>
      ) : undefined}
    </>
  );
}
