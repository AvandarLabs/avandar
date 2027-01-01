import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers";
import { JobWakeError, SessionExpiredError } from "$/ServerApiClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { Logger } from "@/utils/Logger";
import {
  TEST_CHAINS,
  TEST_DATASET_ID,
  TEST_JOB_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createFakeServices,
  makeAgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { startLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { RunStartOutcome } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";

const STARTED = { kind: "started", jobId: TEST_JOB_ID };
const OTHER_JOB_ID = uuid<BackgroundJob.Id>();
const PRIVATE_SENTINEL = "synthetic-private-address-5521";

/** The settings agreed to in the running test. */
let expectedBinding: ExpectedGeocodeBinding;

function _start(
  services: FindLocationsServices,
  overrides: Partial<Parameters<typeof startLocationsRun>[0]> = {},
): Promise<RunStartOutcome> {
  return startLocationsRun({
    services,
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    userId: TEST_USER_ID,
    chains: TEST_CHAINS,
    expectedBinding,
    ...overrides,
  });
}

function _rejectWith(error: unknown): () => Promise<never> {
  return async () => {
    throw error;
  };
}

describe("startLocationsRun", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    ({ expectedBinding } = makeAgreedRunSummary());
    warnSpy = vi.spyOn(Logger, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("when the run is accepted", () => {
    it("sends only the agreed dataset, addresses and settings, once", async () => {
      const services = createFakeServices();

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(vi.mocked(services.startRun).mock.calls).toStrictEqual([
        [{ datasetId: TEST_DATASET_ID, chains: TEST_CHAINS, expectedBinding }],
      ]);
    });

    it("records one consent with the sent count before waking the server", async () => {
      const services = createFakeServices();

      await _start(services);

      expect(vi.mocked(services.recordConsent).mock.calls).toStrictEqual([
        [
          {
            workspaceId: TEST_WORKSPACE_ID,
            userId: TEST_USER_ID,
            addressCount: 3,
          },
        ],
      ]);
      expect(services.wake).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).toHaveBeenCalledBefore(
        vi.mocked(services.wake),
      );
    });

    it("looks for the new run among the running jobs without waiting for it", async () => {
      const services = createFakeServices({
        refreshRunningJobs: vi.fn(() => {
          return new Promise<void>(() => {});
        }),
      });

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
    });

    it("starts once and gives both presses the same outcome on a double press", async () => {
      const services = createFakeServices();

      const outcomes = await Promise.all([_start(services), _start(services)]);

      expect(outcomes).toStrictEqual([STARTED, STARTED]);
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).toHaveBeenCalledTimes(1);
      expect(services.wake).toHaveBeenCalledTimes(1);
    });

    it("starts once when the services are rebuilt while the start is pending", async () => {
      const reply = Promise.withResolvers<BackgroundJob.Id>();
      const services = createFakeServices({
        startRun: vi.fn(() => {
          return reply.promise;
        }),
      });

      const first = _start(services);
      const second = _start(
        { ...services },
        { expectedBinding: { ...expectedBinding } },
      );
      reply.resolve(TEST_JOB_ID);

      expect(await Promise.all([first, second])).toStrictEqual([
        STARTED,
        STARTED,
      ]);
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).toHaveBeenCalledTimes(1);
    });

    it("returns the same run without sending again on a press after it started", async () => {
      const services = createFakeServices();
      await _start(services);

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(await _start({ ...services })).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).toHaveBeenCalledTimes(1);
      expect(services.wake).toHaveBeenCalledTimes(1);
    });

    it.each([
      {
        label: "another dataset",
        makeOverrides: () => {
          return { datasetId: uuid<Dataset.Id>() };
        },
      },
      {
        label: "another person",
        makeOverrides: () => {
          return { userId: uuid() };
        },
      },
      {
        label: "a later agreement",
        makeOverrides: () => {
          return { expectedBinding: makeAgreedRunSummary().expectedBinding };
        },
      },
    ])(
      "sends a separate run for $label with the same services",
      async ({ makeOverrides }) => {
        const services = createFakeServices({
          startRun: vi
            .fn<FindLocationsServices["startRun"]>()
            .mockResolvedValueOnce(TEST_JOB_ID)
            .mockResolvedValueOnce(OTHER_JOB_ID),
        });

        const outcomes = await Promise.all([
          _start(services),
          _start(services, makeOverrides()),
        ]);

        expect(outcomes).toStrictEqual([
          STARTED,
          { kind: "started", jobId: OTHER_JOB_ID },
        ]);
        expect(services.startRun).toHaveBeenCalledTimes(2);
      },
    );

    it("keeps the run without starting again when its consent cannot be saved", async () => {
      const services = createFakeServices({
        recordConsent: vi.fn(_rejectWith(new Error(PRIVATE_SENTINEL))),
      });

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).toHaveBeenCalledTimes(1);
      expect(services.wake).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(
        PRIVATE_SENTINEL,
      );
    });
  });

  describe("when the run is refused", () => {
    const REFUSAL_KINDS = [
      ...GEOCODE_START_REFUSAL_HINTS.filter((hint) => {
        return hint !== "allowance_exceeded";
      }),
      "session_refreshed" as const,
    ];

    it.each([
      ...REFUSAL_KINDS.map((kind) => {
        return { kind };
      }),
      { kind: "allowance_exceeded" as const, remainingLookups: 12 },
    ])("reports $kind and does nothing else", async (refusal) => {
      const services = createFakeServices({
        startRun: vi.fn(_rejectWith(new GeocodeStartRefusedError(refusal))),
      });

      expect(await _start(services)).toStrictEqual({
        kind: "failed",
        failure: refusal,
      });
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.recordConsent).not.toHaveBeenCalled();
      expect(services.wake).not.toHaveBeenCalled();
      expect(services.cancelRun).not.toHaveBeenCalled();
      expect(services.refreshRunningJobs).not.toHaveBeenCalled();
    });

    it("starts again on a new press", async () => {
      const services = createFakeServices({
        startRun: vi
          .fn<FindLocationsServices["startRun"]>()
          .mockRejectedValueOnce(
            new GeocodeStartRefusedError({ kind: "session_refreshed" }),
          )
          .mockResolvedValueOnce(TEST_JOB_ID),
      });

      await _start(services);

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(2);
    });
  });

  describe("when the start may have been accepted", () => {
    it.each([
      {
        label: "a lost reply",
        error: new BackgroundJobClientError("transient"),
      },
      {
        label: "an expired session",
        error: new SessionExpiredError("background_jobs/startGeocodeDataset"),
      },
      {
        label: "an owner change",
        error: new BackgroundJobClientError("stale"),
      },
      {
        label: "an untyped error with a known hint",
        error: Object.assign(new Error(PRIVATE_SENTINEL), {
          hint: "already_running",
          status: 503,
        }),
      },
    ])(
      "reports an unknown outcome after $label without sending again",
      async ({ error }) => {
        const services = createFakeServices({
          startRun: vi.fn(_rejectWith(error)),
        });

        expect(await _start(services)).toStrictEqual({
          kind: "failed",
          failure: { kind: "unknown", didRefreshRunningJobs: true },
        });
        expect(services.startRun).toHaveBeenCalledTimes(1);
        expect(services.recordConsent).not.toHaveBeenCalled();
        expect(services.wake).not.toHaveBeenCalled();
        expect(services.cancelRun).not.toHaveBeenCalled();
        expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(
          PRIVATE_SENTINEL,
        );
      },
    );

    it("finishes looking for the run before allowing another press", async () => {
      const search = Promise.withResolvers<void>();
      const services = createFakeServices({
        startRun: vi.fn(
          _rejectWith(new BackgroundJobClientError("transient")),
        ),
        refreshRunningJobs: vi.fn(() => {
          return search.promise;
        }),
      });

      const first = _start(services);
      await vi.waitFor(() => {
        expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
      });
      const second = _start(services);
      search.resolve();

      const unknown = {
        kind: "failed",
        failure: { kind: "unknown", didRefreshRunningJobs: true },
      };
      expect(await Promise.all([first, second])).toStrictEqual([
        unknown,
        unknown,
      ]);
      expect(services.startRun).toHaveBeenCalledTimes(1);
    });

    it("starts again on a new press", async () => {
      const services = createFakeServices({
        startRun: vi
          .fn<FindLocationsServices["startRun"]>()
          .mockRejectedValueOnce(new BackgroundJobClientError("transient"))
          .mockResolvedValueOnce(TEST_JOB_ID),
      });

      await _start(services);

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(2);
    });

    it("reports the running jobs as not refreshed when looking for the run fails", async () => {
      const services = createFakeServices({
        startRun: vi.fn(
          _rejectWith(new BackgroundJobClientError("transient")),
        ),
        refreshRunningJobs: vi.fn(_rejectWith(new Error(PRIVATE_SENTINEL))),
      });

      expect(await _start(services)).toStrictEqual({
        kind: "failed",
        failure: { kind: "unknown", didRefreshRunningJobs: false },
      });
    });
  });

  describe("when waking the server fails", () => {
    it.each([
      { label: "a 502", error: new JobWakeError(502) },
      { label: "a network failure or an abort", error: new JobWakeError(0) },
      { label: "an expired session", error: new SessionExpiredError("wake") },
      {
        label: "an owner change",
        error: new BackgroundJobClientError("stale"),
      },
      {
        label: "an untyped 503",
        error: Object.assign(new Error(PRIVATE_SENTINEL), { status: 503 }),
      },
    ])("keeps the accepted run after $label", async ({ error }) => {
      const services = createFakeServices({ wake: vi.fn(_rejectWith(error)) });

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(services.wake).toHaveBeenCalledTimes(1);
      expect(services.cancelRun).not.toHaveBeenCalled();
      expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(
        PRIVATE_SENTINEL,
      );
    });

    it.each([
      { label: "the cancel is acknowledged", cancelRun: async () => {} },
      {
        label: "the reply to the cancel is lost",
        cancelRun: _rejectWith(new BackgroundJobClientError("transient")),
      },
    ])(
      "says finding locations is not set up when $label and the run reads as cancelled",
      async ({ cancelRun }) => {
        const services = createFakeServices({
          wake: vi.fn(_rejectWith(new JobWakeError(503))),
          cancelRun: vi.fn(cancelRun),
          isRunCancelled: vi.fn(async () => {
            return true;
          }),
        });

        expect(await _start(services)).toStrictEqual({
          kind: "failed",
          failure: { kind: "not_set_up" },
        });
        expect(vi.mocked(services.cancelRun).mock.calls).toStrictEqual([
          [{ jobId: TEST_JOB_ID }],
        ]);
        expect(services.cancelRun).toHaveBeenCalledBefore(
          vi.mocked(services.isRunCancelled),
        );
        expect(services.startRun).toHaveBeenCalledTimes(1);
      },
    );

    it("starts again on a new press after the run was cancelled", async () => {
      const services = createFakeServices({
        wake: vi
          .fn<FindLocationsServices["wake"]>()
          .mockRejectedValueOnce(new JobWakeError(503))
          .mockResolvedValueOnce(undefined),
      });

      await _start(services);

      expect(await _start(services)).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(2);
    });

    it.each([
      {
        label: "the run is still active or already finished",
        cancelRun: async () => {},
        isRunCancelled: async () => {
          return false;
        },
      },
      {
        label: "the run cannot be read back",
        cancelRun: async () => {},
        isRunCancelled: _rejectWith(new BackgroundJobClientError("forbidden")),
      },
      {
        label: "the owner changes during the cancel",
        cancelRun: _rejectWith(new BackgroundJobClientError("stale")),
        isRunCancelled: _rejectWith(new BackgroundJobClientError("stale")),
      },
    ])(
      "keeps the accepted run after a 503 when $label",
      async ({ cancelRun, isRunCancelled }) => {
        const services = createFakeServices({
          wake: vi.fn(_rejectWith(new JobWakeError(503))),
          cancelRun: vi.fn(cancelRun),
          isRunCancelled: vi.fn(isRunCancelled),
        });

        expect(await _start(services)).toStrictEqual(STARTED);
        expect(services.cancelRun).toHaveBeenCalledTimes(1);
        expect(services.isRunCancelled).toHaveBeenCalledTimes(1);
        expect(services.startRun).toHaveBeenCalledTimes(1);
        expect(services.recordConsent).toHaveBeenCalledTimes(1);
      },
    );
  });
});
