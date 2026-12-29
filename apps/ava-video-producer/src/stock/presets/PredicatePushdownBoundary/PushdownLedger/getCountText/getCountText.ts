/** Endings of English plurals and how one of them ends, the first that fits. */
const ONE_OF = [
  // These are the same for one, or are no plural.
  { plural: /(?:series|species|[^aeiou]us|is|ss)$/u, singular: "$&" },
  { plural: /ies$/u, singular: "y" },
  { plural: /(ss|sh|tch|x)es$/u, singular: "$1" },
  { plural: /(ia|[^aeiou]u)ses$/u, singular: "$1s" },
  { plural: /s$/u, singular: "" },
];

/**
 * A count with its unit, which is authored as a plural: "2 records", but
 * "1 record". A unit without a plural ending is written as it is.
 */
export function getCountText({
  value,
  unit,
}: Readonly<{ value: number; unit: string }>): string {
  const ending = ONE_OF.find(({ plural }) => {
    return plural.test(unit);
  });
  return value === 1 && ending
    ? `1 ${unit.replace(ending.plural, ending.singular)}`
    : `${value} ${unit}`;
}
