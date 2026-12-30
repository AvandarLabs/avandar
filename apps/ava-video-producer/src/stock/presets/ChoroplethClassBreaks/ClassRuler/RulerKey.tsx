import {
  CLASS_BREAK_USUAL_SIZE,
  RULER,
  ZONE_GRID,
} from "../classBreakPlaces.constants";
import { RulerKeyEntry } from "./RulerKeyEntry";
import { useAreKeyLabelsFitting } from "./useAreKeyLabelsFitting";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

const { left, columnPitch, numColumns } = ZONE_GRID;
const { y: middle, reach, pointRadius, pointPitch } = RULER;
const GAP = 8;
const ROW_PITCH = 51;

/** The first baseline of the key, under the mark and the lowest point. */
function _getTop(values: readonly number[]): number {
  const numShared = Math.max(
    ...values.map((value) => {
      return values.filter((other) => {
        return other === value;
      }).length;
    }),
  );
  const lowestPoint = (numShared - 1) * pointPitch + pointRadius;
  return (
    middle + Math.max(reach, lowestPoint) + GAP + CLASS_BREAK_USUAL_SIZE.label
  );
}

/**
 * Which zones the points stand for, in the order of the scale. Values that
 * are too long for a line leave it out, as every zone shows its value itself.
 */
export function RulerKey({
  zones,
}: Readonly<{ zones: Input["zones"] }>): ReactNode {
  const entries = zones
    .flatMap(({ id, label, value }, index) => {
      return value === null ? [] : [{ id, label, value, index }];
    })
    .sort((one, other) => {
      return one.value - other.value;
    });
  const isFitting = useAreKeyLabelsFitting(entries);
  const top = _getTop(
    entries.map(({ value }) => {
      return value;
    }),
  );
  return isFitting
    ? entries.map((entry, place) => {
        return (
          <RulerKeyEntry
            key={entry.id}
            entry={entry}
            x={left + (place % numColumns) * columnPitch}
            y={top + Math.floor(place / numColumns) * ROW_PITCH}
          />
        );
      })
    : null;
}
