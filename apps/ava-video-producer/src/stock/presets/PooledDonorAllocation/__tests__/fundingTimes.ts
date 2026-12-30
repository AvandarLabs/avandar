import {
  DRAWN_INPUTS,
  getNumCredits,
  INPUTS,
  THEMED_INPUTS,
} from "./fundingInputs";
import { TIMED_THEMES } from "./fundingStage";
import type { Input } from "../PooledDonorAllocation.schema";

/** The frames on which the credits go into the pool. */
export const POUR = {
  /** The first frame on which the trays tip. */
  from: 33,
  /** The frame on which the pool is complete. */
  to: 58,
};

/** The frames on which the coordinator moves each batch. */
const BATCHES = {
  few: [
    { from: 65, to: 85 },
    { from: 88, to: 108 },
  ],
  three: [
    { from: 65, to: 85 },
    { from: 86, to: 106 },
    { from: 107, to: 127 },
  ],
};

/** A request that credits go to, and when they do. */
export type Batch = {
  requestId: string;
  numCredits: number;
  from: number;
  to: number;
};

/** One batch for each request that gets any credits, in their order. */
export function getBatches(input: Readonly<Input>): Batch[] {
  const funded = input.requests
    .map(({ id }) => {
      const numCredits = getNumCredits({ input, requestId: id });
      return { requestId: id, numCredits };
    })
    .filter(({ numCredits }) => {
      return numCredits > 0;
    });
  const windows = funded.length === 3 ? BATCHES.three : BATCHES.few;
  return funded.map((batch, index) => {
    return { ...batch, ...windows[index] };
  });
}

/** The last frame on which each batch still lies in the pool. */
export function getRests(input: Readonly<Input>): number[] {
  return getBatches(input).map(({ from }) => {
    return from - 1;
  });
}

/** How many frames after that something has happened to a batch. */
export const HANDLING = {
  /** It is out of the pool, in the bracket. */
  pickup: 4,
  /** It is at its envelope, and counts there. */
  arrival: 14,
  /** The arms of the bracket are down again. */
  folded: 16,
};

/** From here on nothing moves until the loop fades out. */
export function getHoldStart(input: Readonly<Input>): number {
  return getBatches(input).length === 3 ? 128 : 117;
}

/** One clip whose timing is checked. */
export type FundingCase = { name: string; themeName: string; input: Input };

/** Every input in Classic, and some under each timing a theme names. */
export const TIMED_CASES: FundingCase[] = [
  ...Object.entries({ ...INPUTS, ...DRAWN_INPUTS }).map(([name, input]) => {
    return { themeName: "classic", input, name: `classic, ${name}` };
  }),
  ...TIMED_THEMES.filter((themeName) => {
    return themeName !== "classic";
  }).flatMap((themeName) => {
    return Object.entries(THEMED_INPUTS).map(([name, input]) => {
      return { themeName, input, name: `${themeName}, ${name}` };
    });
  }),
];
