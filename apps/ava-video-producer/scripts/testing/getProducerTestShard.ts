/**
 * The first CI worker owns the two showcase server builds. The remaining
 * workers use Node's round-robin file distribution, also applied within
 * the text-fit matrix so one process never owns all presets in CI.
 */
export function getProducerTestShard(shard: string | undefined): {
  isShowcase: boolean;
  includes: (index: number) => boolean;
} {
  if (shard === undefined) {
    return {
      isShowcase: false,
      includes: () => {
        return true;
      },
    };
  }
  const [worker, total] = shard.split("/").map(Number);
  if (
    !/^[1-9]\d*\/[1-9]\d*$/.test(shard) ||
    !Number.isSafeInteger(total) ||
    total < 2 ||
    worker > total
  ) {
    throw new Error(`Invalid producer test shard: ${shard}`);
  }
  return {
    isShowcase: worker === 1,
    includes: (index: number) => {
      return index % (total - 1) === worker - 2;
    },
  };
}
