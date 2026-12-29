/**
 * Returns the items one of several machines runs, for example `2/4` for the
 * second of four, or all of them without a shard. Items are dealt out in
 * turn, so each machine gets a mix of the long and the short ones.
 */
export function getTestShard<Item>({
  items,
  shard,
}: Readonly<{
  items: readonly Item[];
  shard: string | undefined;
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
  return items.filter((_, index) => {
    return index % total === machine - 1;
  });
}
