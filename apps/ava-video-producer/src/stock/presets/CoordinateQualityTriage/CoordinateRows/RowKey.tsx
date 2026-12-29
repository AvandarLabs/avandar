import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { TriageKey } from "../TriageKey/TriageKey";
import { useOutcomeColor } from "../TriageKey/useOutcomeColor";
import { KEY } from "../triagePlaces.constants";
import { RowReference } from "./RowReference";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { row: TriagedRow; accent: string; y: number };

/**
 * The key that stays at the head of a row, and the number of its point on the
 * map once it has one.
 */
export function RowKey({ row, accent, y }: Readonly<Props>): ReactNode {
  const outcomeColor = useOutcomeColor(accent)(row.outcome);
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return (
    <>
      <g data-source-key={row.id}>
        <TriageKey
          index={row.index}
          at={{ x: KEY.x, y }}
          // The color of the outcome goes away with the key.
          ringColor={row.isLit && !row.hasLeft ? outcomeColor : quiet}
          slot="key"
          isNamed
          numberData={{ "data-row-key": row.id }}
        />
      </g>
      {row.hasLanded && row.onMap ? (
        <RowReference row={row} y={y} />
      ) : undefined}
    </>
  );
}
