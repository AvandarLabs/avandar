/** Server answers and timings for the refused catalog request tests. */

import { LOCATED_DATASET_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Longer than kept reads stay fresh. */
export const PAST_FRESHNESS_MS = 7 * 60 * 1000;
/** Longer than every retry delay together. */
export const LONGER_THAN_ALL_RETRIES_MS = 60 * 1000;
/** How far apart staggered answers arrive. */
export const ANSWER_STEP_MS = 10;
type ServerAnswer = Readonly<{
  /** The HTTP status. */
  status: number;
  /** The JSON body. */
  body: Readonly<{ code?: string; message: string }>;
}>;

/** A 403 that carries no code. */
export const FORBIDDEN: ServerAnswer = {
  status: 403,
  body: { message: "Forbidden" },
};
/** The answer to an expired token. */
export const EXPIRED_TOKEN: ServerAnswer = {
  status: 401,
  body: { code: "PGRST301", message: "JWT expired" },
};
/** The answer to a read the policies deny. */
export const PERMISSION_DENIED: ServerAnswer = {
  status: 403,
  body: { code: "42501", message: "permission denied" },
};
/** A failure that refuses nothing. */
export const UNAVAILABLE: ServerAnswer = {
  status: 503,
  body: { message: "Unavailable" },
};
/** Datasets whose requests overlap. */
export const OVERLAPPING_DATASET_IDS = [
  LOCATED_DATASET_ID,
  OTHER_DATASET_ID,
  "88888888-8888-4888-8888-888888888881",
  "88888888-8888-4888-8888-888888888882",
] as Dataset.Id[];

/** A JSON response with this status. */
export function makeResponse(
  options: Readonly<{ status: number; body: unknown }>,
): Response {
  return new Response(JSON.stringify(options.body), {
    status: options.status,
    headers: { "content-type": "application/json" },
  });
}
