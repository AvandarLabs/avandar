/*
 * Unit tests for the JobHttp request that starts finding a dataset's
 * locations: exact body, accepted job ID, known refusals, and outcomes that
 * leave the result unknown.
 */

import { describe, expect, it, vi } from "vitest";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";
import {
  JOB_1_ID,
  makeHostileResponse,
  makeSendOptions,
  PRIVATE_SENTINEL,
} from "$/ServerApiClient/jobs/JobHttp/__tests__/JobHttp.fixtures.ts";
import { JobHttp } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

function _sendStart(
  options: Readonly<{
    fetchImpl: typeof fetch;
    overrides?: Readonly<Partial<Parameters<typeof JobHttp.send>[0]>>;
  }>,
): Promise<JobReply> {
  const { fetchImpl, overrides = {} } = options;
  return JobHttp.send(
    makeSendOptions({
      op: createStartGeocodeDatasetOpForTest(),
      fetchImpl,
      ...overrides,
    }),
  );
}

function _makeRefusalResponse(
  body: Readonly<Record<string, unknown>>,
): Response {
  return Response.json(
    { code: "23514", message: PRIVATE_SENTINEL, details: null, ...body },
    { status: 400 },
  );
}

describe("JobHttp start", () => {
  it("posts exactly the three RPC arguments and returns the accepted job ID", async () => {
    const op = createStartGeocodeDatasetOpForTest();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(JOB_1_ID));

    const reply = await _sendStart({ fetchImpl, overrides: { op } });

    expect(reply).toEqual({ kind: "started", jobId: JOB_1_ID });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchImpl.mock.calls[0]!;
    expect(String(rawUrl)).toBe(
      "https://api.example.test/rest/v1/rpc/rpc_background_jobs__start_geocode_dataset",
    );
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("manual");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(String(init?.body))).toStrictEqual({
      p_dataset_id: op.datasetId,
      p_chains: op.chains,
      p_expected_binding: op.expectedBinding,
    });
  });

  it.each(GEOCODE_START_REFUSAL_HINTS)(
    "returns the %s refusal without the server's text",
    async (hint) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(_makeRefusalResponse({ hint }));

      const reply = await _sendStart({ fetchImpl });

      expect(reply).toEqual({ kind: "startRefused", hint, remaining: null });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { details: '{"remaining": 12}', remaining: 12 },
    { details: '{"remaining": 0}', remaining: 0 },
    { details: '{"remaining": -1}', remaining: null },
    { details: '{"remaining": 1.5}', remaining: null },
    { details: '{"remaining": "12"}', remaining: null },
    { details: `{"remaining": "${PRIVATE_SENTINEL}"}`, remaining: null },
    { details: PRIVATE_SENTINEL, remaining: null },
    { details: { remaining: 12 }, remaining: null },
    { details: "null", remaining: null },
  ])(
    "reads $remaining lookups remaining from allowance details $details",
    async ({ details, remaining }) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          _makeRefusalResponse({ hint: "allowance_exceeded", details }),
        );

      expect(await _sendStart({ fetchImpl })).toEqual({
        kind: "startRefused",
        hint: "allowance_exceeded",
        remaining,
      });
    },
  );

  it("ignores a remaining count on any other refusal", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      _makeRefusalResponse({
        hint: "already_running",
        details: '{"remaining": 12}',
      }),
    );

    expect(await _sendStart({ fetchImpl })).toEqual({
      kind: "startRefused",
      hint: "already_running",
      remaining: null,
    });
  });

  it.each([
    {
      label: "an unknown hint",
      response: () => {
        return _makeRefusalResponse({ hint: PRIVATE_SENTINEL });
      },
    },
    {
      label: "a hint only in the message",
      response: () => {
        return _makeRefusalResponse({ message: "no_binding" });
      },
    },
    {
      label: "an unreadable body",
      response: () => {
        return makeHostileResponse({ status: 400, cancelMode: "reject" });
      },
    },
  ])("does not infer a refusal from $label", async ({ response }) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response());

    expect(await _sendStart({ fetchImpl })).toEqual({
      kind: "failure",
      reason: "http",
      status: 400,
      data: null,
    });
  });

  it.each([401, 500, 503])(
    "does not read a refusal hint from HTTP %i",
    async (status) => {
      const readSpy = vi.fn();
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(makeHostileResponse({ status, onRead: readSpy }));

      expect(await _sendStart({ fetchImpl })).toEqual({
        kind: "failure",
        reason: "http",
        status,
        data: null,
      });
      expect(readSpy).not.toHaveBeenCalled();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { label: "a malformed job ID", body: PRIVATE_SENTINEL },
    { label: "a null job ID", body: null },
    { label: "a wrapped job ID", body: [JOB_1_ID] },
  ])("reports $label as invalid after one send", async ({ body }) => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(body));

    expect(await _sendStart({ fetchImpl })).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 200,
      data: null,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when one address breaks a limit", async () => {
    const { chains } = createStartGeocodeDatasetOpForTest();
    const fetchImpl = vi.fn<typeof fetch>();

    expect(
      await _sendStart({
        fetchImpl,
        overrides: {
          op: createStartGeocodeDatasetOpForTest({
            chains: [...chains, { ...chains[0]!, addressKey: " " }],
          }),
        },
      }),
    ).toEqual({ kind: "failure", reason: "invalid", status: 0, data: null });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("withholds an accepted job ID once the owner is no longer current", async () => {
    let current = true;
    const response = Response.json(JOB_1_ID);
    vi.spyOn(response, "json").mockImplementation(async () => {
      current = false;
      return JOB_1_ID;
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);

    expect(
      await _sendStart({
        fetchImpl,
        overrides: {
          isCurrent: () => {
            return current;
          },
        },
      }),
    ).toEqual({ kind: "failure", reason: "stale", status: 0, data: null });
  });

  it("reports a reply lost to the 15-second deadline as a network failure after one send", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn<typeof fetch>((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException(PRIVATE_SENTINEL, "AbortError"));
          });
        });
      });

      const pending = _sendStart({ fetchImpl });
      await vi.advanceTimersByTimeAsync(15_000);

      expect(await pending).toEqual({
        kind: "failure",
        reason: "network",
        status: 0,
        data: null,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
