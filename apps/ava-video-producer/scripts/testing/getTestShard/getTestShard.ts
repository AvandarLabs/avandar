/**
 * Returns the items one of several machines runs, for example `2/4` for the
 * second of four, or all of them without a shard. Items are dealt out from
 * the most to the least costly, each to the machine with the least so far.
 * Every machine works out the same split, so together they run each item
 * once.
 */
export function getTestShard<Item>({
  items,
  shard,
  getCost,
}: Readonly<{
  items: readonly Item[];
  shard: string | undefined;
  /** How much work an item is, in any unit. */
  getCost: (item: Item) => number;
}>): readonly Item[] {
  if (shard === undefined) {
    return items;
  }
  const [machine, total] = shard.split("/").map(Number);
  if (
    !/^[1-9]\d*\/[1-9]\d*$/.test(shard) ||
    !Number.isSafeInteger(total) ||
    machine > total
  ) {
    throw new Error(`Invalid producer test shard: ${shard}`);
  }
  const machines = Array.from({ length: total }, () => {
    return { cost: 0, items: new Array<Item>() };
  });
  const costed = items.map((item) => {
    return { item, cost: getCost(item) };
  });
  costed
    .sort((a, b) => {
      return b.cost - a.cost;
    })
    .forEach(({ item, cost }) => {
      const least = machines.reduce((best, candidate) => {
        return candidate.cost < best.cost ? candidate : best;
      });
      least.cost += cost;
      least.items.push(item);
    });
  return machines[machine - 1].items;
}
