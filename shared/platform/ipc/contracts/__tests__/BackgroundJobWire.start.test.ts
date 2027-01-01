/*
 * Unit tests for the request that starts finding a dataset's locations and
 * its replies as they cross the background job wire.
 */

import { describe, expect, it } from "vitest";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest.ts";

const USER_UUID = "11111111-1111-4111-8111-111111111111";
const JOB_UUID = "22222222-2222-4222-8222-222222222222";
const COLUMN_UUID = "99999999-9999-4999-8999-999999999999";
const PRIVATE_SENTINEL = "private-contract-sentinel";

describe("BackgroundJobWire start request", () => {
  it("returns a separate copy that keeps every agreed value", () => {
    const op = createStartGeocodeDatasetOpForTest();
    const owner = { userId: USER_UUID, generation: 2 };

    const parsed = BackgroundJobWire.parseExecuteRequest({ owner, op });

    expect(parsed).toStrictEqual({ owner, op });
    op.chains[0]!.levels.pop();
    op.expectedBinding.addressColumnIds.reverse();
    expect(parsed).toStrictEqual({
      owner,
      op: createStartGeocodeDatasetOpForTest(),
    });
  });

  it.each([
    { label: "an extra field", overrides: { bearer: PRIVATE_SENTINEL } },
    { label: "a malformed dataset ID", overrides: { datasetId: "bad-uuid" } },
    {
      label: "settings of another dataset",
      overrides: { datasetId: JOB_UUID },
    },
    { label: "no settings", overrides: { expectedBinding: undefined } },
    { label: "no addresses", overrides: { chains: [] } },
    {
      label: "one address over the key limit",
      overrides: {
        chains: [
          ...createStartGeocodeDatasetOpForTest().chains,
          {
            addressKey: `${"é".repeat(1_000)}a`,
            addressText: "Lima",
            levels: [{ level: 0, text: "Lima" }],
          },
        ],
      },
    },
  ])("is rejected with $label", ({ overrides }) => {
    expect(
      BackgroundJobWire.parseJobOp({
        ...createStartGeocodeDatasetOpForTest(),
        ...overrides,
      }),
    ).toBeUndefined();
  });

  it.each([
    { field: "consentedBy", problem: "extra", value: USER_UUID },
    { field: "id", problem: "malformed", value: "bad" },
    { field: "workspaceId", problem: "null", value: null },
    { field: "updatedAt", problem: "a date object", value: new Date(0) },
    {
      field: "updatedAt",
      problem: "without a time zone",
      value: "2026-12-20T10:00:00.123456",
    },
    { field: "countryCode", problem: "uppercase", value: "PE" },
    { field: "language", problem: "too long", value: "spa" },
    { field: "addressColumnIds", problem: "empty", value: [] },
    {
      field: "addressColumnIds",
      problem: "repeated",
      value: [COLUMN_UUID, COLUMN_UUID],
    },
    {
      field: "addressColumnIds",
      problem: "partly malformed",
      value: [COLUMN_UUID, "bad"],
    },
    {
      field: "addressColumnIds",
      problem: "longer than six",
      value: Array.from({ length: 7 }, (_unused, index) => {
        return `9999999${index}-9999-4999-8999-999999999999`;
      }),
    },
  ])("is rejected when settings $field is $problem", ({ field, value }) => {
    const op = createStartGeocodeDatasetOpForTest();

    expect(
      BackgroundJobWire.parseJobOp({
        ...op,
        expectedBinding: { ...op.expectedBinding, [field]: value },
      }),
    ).toBeUndefined();
  });

  it("is rejected when any one of the seven settings is missing", () => {
    const op = createStartGeocodeDatasetOpForTest();
    const settings = Object.entries(op.expectedBinding);

    expect(settings).toHaveLength(7);
    settings.forEach(([missingKey]) => {
      const expectedBinding = Object.fromEntries(
        settings.filter(([key]) => {
          return key !== missingKey;
        }),
      );
      expect(
        BackgroundJobWire.parseJobOp({ ...op, expectedBinding }),
      ).toBeUndefined();
    });
  });

  it("is the only operation that is never sent again automatically", () => {
    const kinds = [
      "byId",
      "unfinished",
      "cancel",
      "wake",
      "startGeocodeDataset",
    ] as const;

    expect(
      kinds.filter((kind) => {
        return !BackgroundJobWire.canResendAfterRejection(kind);
      }),
    ).toEqual(["startGeocodeDataset"]);
  });
});

describe("BackgroundJobWire start reply", () => {
  it("accepts a started run, each known refusal, and a refreshed session", () => {
    const replies = [
      { kind: "started", jobId: JOB_UUID },
      ...GEOCODE_START_REFUSAL_HINTS.map((hint) => {
        return { kind: "startRefused", hint, remaining: null };
      }),
      { kind: "startRefused", hint: "allowance_exceeded", remaining: 0 },
      { kind: "startRefused", hint: "allowance_exceeded", remaining: 12 },
      {
        kind: "failure",
        reason: "session_refreshed",
        status: 401,
        data: null,
      },
    ];

    expect(GEOCODE_START_REFUSAL_HINTS).toHaveLength(8);
    replies.forEach((reply) => {
      expect(BackgroundJobContracts.execute.parseResponse(reply)).toStrictEqual(
        reply,
      );
    });
  });

  it("turns forged replies into invalid without leaking fields", () => {
    const refused = { kind: "startRefused", hint: "allowance_exceeded" };
    const forgedReplies: unknown[] = [
      { kind: "started", jobId: PRIVATE_SENTINEL },
      { kind: "started", jobId: JOB_UUID, payload: PRIVATE_SENTINEL },
      { kind: "startRefused", hint: PRIVATE_SENTINEL, remaining: null },
      refused,
      { ...refused, remaining: -1 },
      { ...refused, remaining: 1.5 },
      { ...refused, remaining: PRIVATE_SENTINEL },
      { ...refused, remaining: 1, message: PRIVATE_SENTINEL },
      { kind: "startRefused", hint: "no_binding", remaining: 4 },
      { kind: "failure", reason: "session_refreshed", status: 0, data: null },
    ];

    forgedReplies.forEach((raw) => {
      expect(BackgroundJobContracts.execute.parseResponse(raw)).toEqual({
        kind: "failure",
        reason: "invalid",
        status: 0,
        data: null,
      });
    });
  });
});
