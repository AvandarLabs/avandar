/**
 * Shared test fixtures for `GeocodeDatasetJobParsers` payload and state
 * validation suites.
 */
import type {
  GeocodeDatasetPayload,
  GeocodeDatasetState,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

/** Fixed binding UUID used as the `id` of the default test payload. */
export const BINDING_ID = "11111111-1111-4111-8111-111111111111";

/** Fixed dataset UUID used in the default test payload. */
export const DATASET_ID = "22222222-2222-4222-8222-222222222222";

/** Fixed workspace UUID used in the default test payload. */
export const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";

/** First address column UUID, used in the default test payload. */
export const COL_A = "44444444-4444-4444-8444-444444444444";

/** Second address column UUID, used in the default test payload. */
export const COL_B = "55555555-5555-4555-8555-555555555555";

/** Third distinct address column UUID for column limit tests. */
export const COL_C = "66666666-6666-4666-8666-666666666666";

/** Fourth distinct address column UUID for column limit tests. */
export const COL_D = "77777777-7777-4777-8777-777777777777";

/** Fifth distinct address column UUID for column limit tests. */
export const COL_E = "88888888-8888-4888-8888-888888888888";

/** Sixth distinct address column UUID for column limit tests. */
export const COL_F = "99999999-9999-4999-8999-999999999999";

/** Seventh distinct address column UUID for over-limit column tests. */
export const COL_G = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/** Fixed submission UUID of the batch in the default test state. */
export const SUBMISSION_ID_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** Second distinct submission UUID for multi-batch state tests. */
export const SUBMISSION_ID_2 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

/** Builds a valid `GeocodeDatasetPayload` fixture with optional overrides. */
export function makeValidPayload(
  overrides: Readonly<Partial<GeocodeDatasetPayload>> = {},
): GeocodeDatasetPayload {
  return {
    id: BINDING_ID,
    updatedAt: "2026-12-29T05:00:00.123456Z",
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [COL_A, COL_B],
    countryCode: "pe",
    language: "es",
    chains: [
      {
        addressKey: "av larco 123|lima",
        addressText: "Av. Larco 123, Lima",
        levels: [
          { level: 0, text: "Av. Larco 123, Lima" },
          { level: 1, text: "Miraflores, Lima" },
          { level: 2, text: "Lima" },
        ],
      },
    ],
    ...overrides,
  };
}

/** Builds a valid non-empty `GeocodeDatasetState` fixture with overrides. */
export function makeValidState(
  overrides: Readonly<Partial<GeocodeDatasetState>> = {},
): GeocodeDatasetState {
  return {
    level: 1,
    batches: [
      {
        submissionId: SUBMISSION_ID_1,
        batchId: "batch_abc-123",
        texts: ["Av. Larco 123, Lima"],
        deadlineAt: "2026-12-29T05:30:00.123456Z",
        retryUsed: false,
      },
    ],
    resultsByText: {
      "Av. Larco 123, Lima": {
        text: "Av. Larco 123, Lima",
        isFound: true,
        latitude: -12.1219,
        longitude: -77.0297,
        label: "Av. Larco 123, Miraflores, Lima, Peru",
        confidence: 0.92,
        resultType: "building",
      },
    },
    ...overrides,
  };
}
