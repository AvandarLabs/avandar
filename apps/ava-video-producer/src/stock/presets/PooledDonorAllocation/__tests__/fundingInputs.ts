import { propEq, propNotEq } from "@avandar/utils";
import {
  changedInput,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
  unequalBatchFixtures,
} from "../PooledDonorAllocation.fixtures";
import type { Input } from "../PooledDonorAllocation.schema";

type Donor = Input["contributions"][number];

/** Donors with a mark of two letters each, and how many credits they give. */
function _getDonors(
  donors: ReadonlyArray<
    Readonly<{ credits: number; earmarkedRequestId: string | null }>
  >,
): Donor[] {
  return donors.map((donor, index) => {
    const mark = ["WW", "MM", "QQ", "@@"][index];
    return { ...donor, mark, id: mark, donorLabel: `Example donor ${mark}` };
  });
}

/** Three requests that share fourteen credits about evenly. */
const threeRequests: Input = {
  ...DEFAULT_INPUT,
  requests: [
    { id: "food", label: "Example food transport" },
    { id: "shelter", label: "Example shelter access" },
    { id: "health", label: "Example health outreach" },
  ],
  contributions: _getDonors([
    { credits: 5, earmarkedRequestId: "health" },
    { credits: 4, earmarkedRequestId: null },
    { credits: 3, earmarkedRequestId: "food" },
    { credits: 2, earmarkedRequestId: null },
  ]),
  allocations: [
    { contributionId: "WW", requestId: "health", credits: 4 },
    { contributionId: "MM", requestId: "food", credits: 2 },
    { contributionId: "MM", requestId: "shelter", credits: 2 },
    { contributionId: "QQ", requestId: "food", credits: 3 },
    { contributionId: "@@", requestId: "shelter", credits: 1 },
    { contributionId: "@@", requestId: "health", credits: 1 },
  ],
};

/** The last donor gives the most, and all of it to the first request. */
const fiveFromTheLast: Input = {
  ...DEFAULT_INPUT,
  contributions: _getDonors([
    { credits: 3, earmarkedRequestId: "shelter" },
    { credits: 3, earmarkedRequestId: null },
    { credits: 3, earmarkedRequestId: null },
    { credits: 5, earmarkedRequestId: "food" },
  ]),
  allocations: [
    { contributionId: "WW", requestId: "shelter", credits: 3 },
    { contributionId: "MM", requestId: "shelter", credits: 3 },
    { contributionId: "QQ", requestId: "food", credits: 2 },
    { contributionId: "@@", requestId: "food", credits: 5 },
  ],
};

/** Nothing is left in the pool. */
const noResidual: Input = {
  ...DEFAULT_INPUT,
  allocations: [
    ...DEFAULT_INPUT.allocations.filter(propNotEq("contributionId", "b")),
    { contributionId: "b", requestId: "food", credits: 1 },
    { contributionId: "b", requestId: "shelter", credits: 2 },
  ],
};

const threeWithThirteen: Input = {
  ...DENSE_INPUT,
  envelopeArrangement: "side-by-side",
};

/** Every input the schema accepts that the picture is checked with. */
export const INPUTS: Record<string, Input> = {
  default: DEFAULT_INPUT,
  changed: changedInput,
  minimum: MINIMUM_INPUT,
  dense: DENSE_INPUT,
  ...Object.fromEntries(
    unequalBatchFixtures.map(({ id, input }) => {
      return [id, input];
    }),
  ),
  "three requests": threeRequests,
  "three requests side by side": threeWithThirteen,
  "five from the last donor": fiveFromTheLast,
  "no residual": noResidual,
};

const fourteenToOne: Input = {
  ...DENSE_INPUT,
  requests: DENSE_INPUT.requests.slice(0, 2),
  allocations: DENSE_INPUT.contributions.map(({ id, credits }) => {
    return { contributionId: id, requestId: "0", credits };
  }),
};

/**
 * Requests that no credit goes to. The schema refuses these, so they are only
 * drawn, to see that a request without credits is passed over.
 */
export const DRAWN_INPUTS: Record<string, Input> = {
  "14 to one, fan": fourteenToOne,
  "14 to one, side by side": {
    ...fourteenToOne,
    envelopeArrangement: "side-by-side",
  },
  "a request without credits": {
    ...threeRequests,
    allocations: threeRequests.allocations.filter(
      propNotEq("requestId", "shelter"),
    ),
  },
};

/** The inputs that every theme is checked with. */
export const THEMED_INPUTS: Record<string, Input> = {
  default: INPUTS.default,
  "three requests": INPUTS["three requests"],
  "1-13-fan": INPUTS["1-13-fan"],
};

/** How many credits go to one request, or stay in the pool for `null`. */
export function getNumCredits({
  input,
  requestId,
}: Readonly<{ input: Input; requestId: string | null }>): number {
  const sum = (items: ReadonlyArray<{ credits: number }>): number => {
    return items.reduce((total, { credits }) => {
      return total + credits;
    }, 0);
  };
  return requestId === null
    ? sum(input.contributions) - sum(input.allocations)
    : sum(input.allocations.filter(propEq("requestId", requestId)));
}
