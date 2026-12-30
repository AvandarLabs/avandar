/** The classes of a zone. A zone without data is in neither of the two. */
export type ZoneClass = "low" | "high" | "missing";

/** The class of a value: below the border it is low, on the border high. */
export function getZoneClass({
  value,
  threshold,
}: Readonly<{ value: number | null; threshold: number }>): ZoneClass {
  if (value === null) {
    return "missing";
  }
  return value < threshold ? "low" : "high";
}
