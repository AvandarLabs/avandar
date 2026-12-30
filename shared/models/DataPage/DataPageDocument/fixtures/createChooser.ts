/** Chooses values, always the same ones in the same order for one seed. */
export type Chooser = {
  /** A whole number from `min` up to and including `max`. */
  int: (min: number, max: number) => number;
  oneOf: <TValue>(values: readonly TValue[]) => TValue;
  chance: (share: number) => boolean;

  /** Between `min` and `max` values made one after another. */
  list: <TValue>(options: {
    min: number;
    max: number;
    make: () => TValue;
  }) => TValue[];
  id: () => string;
};

/**
 * Creates a source of repeatable random choices. Use it for test data that
 * should cover many shapes, so a failure can be run again from its seed.
 */
export function createChooser(seed: number): Chooser {
  let state = seed;
  let idCount = 0;
  // Mulberry32: small, quick, and the same in every runtime.
  const nextShare = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number): number => {
    return min + Math.floor(nextShare() * (max - min + 1));
  };
  return {
    int,
    oneOf: (values) => {
      return values[int(0, values.length - 1)]!;
    },
    chance: (share) => {
      return nextShare() < share;
    },
    list: ({ min, max, make }) => {
      return Array.from({ length: int(min, max) }, make);
    },
    id: () => {
      idCount += 1;
      return `id-${idCount}`;
    },
  };
}
