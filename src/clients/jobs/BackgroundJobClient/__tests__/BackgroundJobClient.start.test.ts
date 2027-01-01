/*
 * Unit tests for `BackgroundJobClient.startGeocodeDataset`: the exact request
 * it sends, and proof that it never sends the same paid request twice.
 */

import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest";
import {
  catchRejection,
  configureJobTestTransport,
  expectClientErrorKind,
  initJobTestSession,
  JOB_1_ID,
  makeStartOptions,
  PRIVATE_SENTINEL,
  resetJobTestState,
  USER_B_ID,
  WEB_SESSION,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import {
  BackgroundJobClient,
  createExpectedGeocodeBinding,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { createGeocodeChainFromParts } from "@/clients/qetl/QueryMediator/datasetLocations/createGeocodeChainFromParts/createGeocodeChainFromParts";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Session } from "@supabase/supabase-js";

const { chains, expectedBinding } = createStartGeocodeDatasetOpForTest();
const { datasetId } = expectedBinding;

function _makeSavedBinding(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    ...expectedBinding,
    addressColumnIds: [...expectedBinding.addressColumnIds],
    consentedAt: "2026-12-20T10:00:00.123456+00:00",
    consentedBy: PRIVATE_SENTINEL as DatasetGeocodingBinding.T["consentedBy"],
    createdAt: "2026-12-20T09:00:00.000001+00:00",
    latitudeColumnId: PRIVATE_SENTINEL as DatasetColumn.Id,
    longitudeColumnId: PRIVATE_SENTINEL as DatasetColumn.Id,
    matchColumnId: PRIVATE_SENTINEL as DatasetColumn.Id,
  });
}

type WebSessionReply = { data: { session: Session }; error: null };

const VALID_SESSION_REPLY: WebSessionReply = {
  data: { session: WEB_SESSION },
  error: null,
};

function _readSentBody(
  fetchImpl: ReturnType<typeof vi.fn<typeof fetch>>,
): unknown {
  return JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body));
}

describe("BackgroundJobClient.startGeocodeDataset", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it("copies only the seven agreed settings out of a saved model", () => {
    const saved = _makeSavedBinding();

    const agreed = createExpectedGeocodeBinding(saved);
    saved.addressColumnIds.reverse();

    expect(agreed).toStrictEqual(
      createStartGeocodeDatasetOpForTest().expectedBinding,
    );
  });

  it("sends the agreed addresses and settings unchanged and returns the job ID", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(JOB_1_ID));
    await initJobTestSession({ fetchImpl });

    const jobId = await BackgroundJobClient.startGeocodeDataset(
      makeStartOptions({ expectedBinding: _makeSavedBinding() }),
    );

    expect(jobId).toBe(JOB_1_ID);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(_readSentBody(fetchImpl)).toStrictEqual({
      p_dataset_id: datasetId,
      p_chains: chains,
      p_expected_binding: expectedBinding,
    });
  });

  it("keeps a leading byte order mark in collected keys and texts", async () => {
    const collected = ["\uFEFF", ""].map((mark) => {
      return createGeocodeChainFromParts({
        row: {
          addressKey: `${mark}calle falsa 123, lima`,
          addressText: `${mark}Calle Falsa 123, Lima`,
          parts: [`${mark}Calle Falsa 123`, "Lima"],
        },
        countryName: "Peru",
      });
    });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(JOB_1_ID));
    await initJobTestSession({ fetchImpl });

    await BackgroundJobClient.startGeocodeDataset(
      makeStartOptions({ chains: collected }),
    );

    expect(_readSentBody(fetchImpl)).toMatchObject({
      p_chains: [
        {
          addressKey: "\uFEFFcalle falsa 123, lima",
          addressText: "\uFEFFCalle Falsa 123, Lima",
          levels: [
            { level: 0, text: "\uFEFFCalle Falsa 123, Lima, Peru" },
            { level: 1, text: "Lima, Peru" },
          ],
        },
        {
          addressKey: "calle falsa 123, lima",
          addressText: "Calle Falsa 123, Lima",
          levels: [
            { level: 0, text: "Calle Falsa 123, Lima, Peru" },
            { level: 1, text: "Lima, Peru" },
          ],
        },
      ],
    });
  });

  it.each([
    {
      label: "an unknown hint",
      respond: async () => {
        return Response.json({ hint: PRIVATE_SENTINEL }, { status: 400 });
      },
    },
    {
      label: "a malformed job ID",
      respond: async () => {
        return Response.json(PRIVATE_SENTINEL);
      },
    },
    {
      label: "a gateway failure",
      respond: async () => {
        return new Response(PRIVATE_SENTINEL, { status: 504 });
      },
    },
    {
      label: "a dropped reply",
      respond: async () => {
        throw new TypeError(PRIVATE_SENTINEL);
      },
    },
  ])(
    "reports $label as transient after exactly one send",
    async ({ respond }) => {
      const fetchImpl = vi.fn<typeof fetch>(respond);
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
        ),
      ).toBe("transient");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it("reports an expired session when a rejected sign-in cannot be refreshed", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(PRIVATE_SENTINEL, { status: 401 }));
    await initJobTestSession({ fetchImpl });

    expect(
      await catchRejection(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      ),
    ).toBeInstanceOf(SessionExpiredError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("keeps the session ready after a refreshed sign-in so a new press sends once", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 401 }))
      .mockResolvedValueOnce(Response.json(JOB_1_ID));
    const ticket = await initJobTestSession({ fetchImpl });
    const freshSession = { ...WEB_SESSION, access_token: "tok-fresh" };
    configureJobTestTransport({
      fetchImpl,
      getWebSession: vi
        .fn()
        .mockResolvedValueOnce(VALID_SESSION_REPLY)
        .mockResolvedValue({ data: { session: freshSession }, error: null }),
      refreshForJobs: vi.fn().mockResolvedValue(freshSession),
    });
    const start = () => {
      return forJobSession(ticket).startGeocodeDataset(makeStartOptions());
    };

    const caught = await catchRejection(start());

    expect(caught).toBeInstanceOf(GeocodeStartRefusedError);
    expect(caught).toMatchObject({ refusal: { kind: "session_refreshed" } });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await start()).toBe(JOB_1_ID);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects as unavailable without a ready session", async () => {
    expect(
      await expectClientErrorKind(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      ),
    ).toBe("unavailable");
  });

  it("rejects a ticket retired before the call without sending", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initJobTestSession({ fetchImpl });
    JobSession.observe("SIGNED_IN", USER_B_ID);

    expect(
      await expectClientErrorKind(
        forJobSession(ticket).startGeocodeDataset(makeStartOptions()),
      ),
    ).toBe("stale");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("stops waiting when cancelled during a stuck session read and never sends late", async () => {
    const session = Promise.withResolvers<WebSessionReply>();
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initJobTestSession({ fetchImpl });
    const getWebSession = vi.fn().mockReturnValue(session.promise);
    configureJobTestTransport({ fetchImpl, getWebSession });
    const controller = new AbortController();

    const pending = forJobSession(
      ticket,
      controller.signal,
    ).startGeocodeDataset(makeStartOptions());
    await vi.waitFor(() => {
      expect(getWebSession).toHaveBeenCalledTimes(1);
    });
    controller.abort();

    expect(await expectClientErrorKind(pending)).toBe("transient");
    session.resolve(VALID_SESSION_REPLY);
    // A timer runs after every promise step a late send would need.
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("gives up on a stuck session read after 45 seconds and never sends late", async () => {
    vi.useFakeTimers();
    try {
      const session = Promise.withResolvers<WebSessionReply>();
      const fetchImpl = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl });
      configureJobTestTransport({
        fetchImpl,
        getWebSession: () => {
          return session.promise;
        },
      });

      const pending = expectClientErrorKind(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      );
      await vi.advanceTimersByTimeAsync(45_000);

      expect(await pending).toBe("transient");
      session.resolve(VALID_SESSION_REPLY);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["web", "desktop"])(
    "sends nothing on the %s when canSend is false",
    async (platform) => {
      const fetchImpl = vi.fn<typeof fetch>();
      const callIpcExecute = vi.fn<() => Promise<JobReply>>();
      const ticket = await initJobTestSession(
        platform === "web" ? { fetchImpl } : { callIpcExecute },
      );
      const start = forJobSession(ticket).startGeocodeDataset({
        ...makeStartOptions(),
        canSend: () => {
          return false;
        },
      });

      expect(await expectClientErrorKind(start)).toBe("transient");
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(callIpcExecute).not.toHaveBeenCalled();
      expect(JobSession.getSnapshot().state).toBe("ready");
    },
  );

  it("starts once through desktop IPC and maps its refusal", async () => {
    const ipc = vi
      .fn<() => Promise<JobReply>>()
      .mockResolvedValueOnce({ kind: "started", jobId: JOB_1_ID })
      .mockResolvedValueOnce({
        kind: "startRefused",
        hint: "already_running",
        remaining: null,
      });
    await initJobTestSession({ callIpcExecute: ipc });

    expect(await BackgroundJobClient.startGeocodeDataset(makeStartOptions())).toBe(
      JOB_1_ID,
    );
    expect(ipc).toHaveBeenCalledTimes(1);
    expect(
      await catchRejection(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      ),
    ).toMatchObject({ refusal: { kind: "already_running" } });
    expect(ipc).toHaveBeenCalledTimes(2);
  });

  it("keeps a desktop session ready after a refreshed sign-in so a new press sends once", async () => {
    const ipc = vi
      .fn<() => Promise<JobReply>>()
      .mockResolvedValueOnce({
        kind: "failure",
        reason: "session_refreshed",
        status: 401,
        data: null,
      })
      .mockResolvedValueOnce({ kind: "started", jobId: JOB_1_ID });
    const ticket = await initJobTestSession({ callIpcExecute: ipc });
    const start = () => {
      return forJobSession(ticket).startGeocodeDataset(makeStartOptions());
    };

    const caught = await catchRejection(start());

    expect(caught).toBeInstanceOf(GeocodeStartRefusedError);
    expect(caught).toMatchObject({ refusal: { kind: "session_refreshed" } });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(ipc).toHaveBeenCalledTimes(1);
    expect(await start()).toBe(JOB_1_ID);
    expect(ipc).toHaveBeenCalledTimes(2);
  });

  it("suspends a desktop session whose rejected sign-in cannot be refreshed", async () => {
    const ipc = vi.fn<() => Promise<JobReply>>().mockResolvedValue({
      kind: "failure",
      reason: "session",
      status: 401,
      data: null,
    });
    await initJobTestSession({ callIpcExecute: ipc });

    expect(
      await catchRejection(
        BackgroundJobClient.startGeocodeDataset(makeStartOptions()),
      ),
    ).toBeInstanceOf(SessionExpiredError);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(ipc).toHaveBeenCalledTimes(1);
  });
});
