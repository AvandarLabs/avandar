/**
 * Unit tests for `createGeoapifyBatchProvider.submitBatch` acceptance envelope
 * validation across HTTP 200 and 202 responses.
 */
import {
  BASE_URL,
  captureRejection,
  expectSanitizedProviderError,
  makeJsonResponse,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { describe, expect, it, vi } from "vitest";

const CONTRADICTORY_ENVELOPES: Array<{ label: string; body: unknown }> = [
  { label: "status failed", body: { id: SECRET_BATCH_ID, status: "failed" } },
  {
    label: "status rejected",
    body: { id: SECRET_BATCH_ID, status: "rejected" },
  },
  { label: "status error", body: { id: SECRET_BATCH_ID, status: "error" } },
  { label: "numeric status 500", body: { id: SECRET_BATCH_ID, status: 500 } },
  {
    label: "error field",
    body: { id: SECRET_BATCH_ID, error: "quota_exceeded" },
  },
  {
    label: "errors field",
    body: { id: SECRET_BATCH_ID, errors: ["invalid"] },
  },
  {
    label: "error_code field",
    body: { id: SECRET_BATCH_ID, error_code: "ERR_LIMIT" },
  },
  {
    label: "errorCode field",
    body: { id: SECRET_BATCH_ID, errorCode: "ERR_LIMIT" },
  },
  {
    label: "error_message field",
    body: { id: SECRET_BATCH_ID, error_message: "Denied" },
  },
  {
    label: "errorMessage field",
    body: { id: SECRET_BATCH_ID, errorMessage: "Denied" },
  },
  {
    label: "message field",
    body: { id: SECRET_BATCH_ID, message: "Bad request" },
  },
  {
    label: "statusCode field",
    body: { id: SECRET_BATCH_ID, statusCode: 400 },
  },
  { label: "ok false", body: { id: SECRET_BATCH_ID, ok: false } },
  { label: "success false", body: { id: SECRET_BATCH_ID, success: false } },
  {
    label: "pending status with error field",
    body: { id: SECRET_BATCH_ID, status: "pending", error: "partial" },
  },
];

const CONTRADICTORY_STATUS_CASES = [200, 202].flatMap((status) => {
  return CONTRADICTORY_ENVELOPES.map((entry) => {
    return { status, label: entry.label, body: entry.body };
  });
});

const VALID_ENVELOPES: Array<{ label: string; body: unknown }> = [
  { label: "bare id", body: { id: SECRET_BATCH_ID } },
  { label: "pending status", body: { id: SECRET_BATCH_ID, status: "pending" } },
  {
    label: "accepted status",
    body: { id: SECRET_BATCH_ID, status: "accepted" },
  },
];

const VALID_STATUS_CASES = [200, 202].flatMap((status) => {
  return VALID_ENVELOPES.map((entry) => {
    return { status, label: entry.label, body: entry.body };
  });
});

describe("createGeoapifyBatchProvider submitBatch acceptance envelopes", () => {
  it.each(CONTRADICTORY_STATUS_CASES)(
    "rejects HTTP $status with $label as ambiguous without replaying",
    async ({ status, body }) => {
      let postCount = 0;
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: vi.fn<typeof fetch>(async () => {
          postCount += 1;
          return makeJsonResponse({ body, status });
        }),
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );

      expect(postCount).toBe(1);
      expectSanitizedProviderError({
        error,
        classification: "ambiguous",
        code: "geoapify_invalid_response",
      });
    },
  );

  it.each(VALID_STATUS_CASES)(
    "accepts HTTP $status with $label",
    async ({ status, body }) => {
      let postCount = 0;
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: vi.fn<typeof fetch>(async () => {
          postCount += 1;
          return makeJsonResponse({ body, status });
        }),
      });

      await expect(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      ).resolves.toEqual({ batchId: SECRET_BATCH_ID });
      expect(postCount).toBe(1);
    },
  );
});
