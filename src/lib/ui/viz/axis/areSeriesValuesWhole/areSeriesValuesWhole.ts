import { isDefined } from "@avandar/utils";
import { getFiniteNumberFromCell } from "@/lib/ui/viz/axis/getFiniteNumberFromCell";
import type { UnknownDataFrame } from "@avandar/utils";

/**
 * Whether every number in the given series is whole, so an axis such as a
 * count can be limited to whole-number ticks. False when the series hold no
 * numbers at all.
 */
export function areSeriesValuesWhole({
  data,
  series,
}: Readonly<{
  data: Readonly<UnknownDataFrame>;
  series: ReadonlyArray<Readonly<{ key: string }>>;
}>): boolean {
  const values = series
    .flatMap(({ key }) => {
      return data.map((row) => {
        return getFiniteNumberFromCell(row[key]);
      });
    })
    .filter(isDefined);
  return (
    values.length > 0 &&
    values.every((value) => {
      return Number.isInteger(value);
    })
  );
}
