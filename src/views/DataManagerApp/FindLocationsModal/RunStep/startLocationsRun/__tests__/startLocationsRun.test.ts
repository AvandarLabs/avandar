import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { GEOCODE_START_REFUSAL_HINTS } from "$/platform/ipc/contracts/BackgroundJobStartHelpers";
import { SessionExpiredError } from "$/ServerApiClient";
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
import {
  STARTED,
  OTHER_JOB_ID,
  PRIVATE_SENTINEL,
  startTestRun,
  rejectWith,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/__tests__/startLocationsRun.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** The settings agreed to in the running test. */
let expectedBinding: ExpectedGeocodeBinding;

function _start(
  options: Omit<Parameters<typeof startTestRun>[0], "expectedBinding"> &
    Partial<Pick<Parameters<typeof startTestRun>[0], "expectedBinding">>,
): ReturnType<typeof startTestRun> {
  return startTestRun({ expectedBinding, ...options });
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

      expect(await _start({ services })).toStrictEqual(STARTED);
      expect(vi.mocked(services.startRun).mock.calls).toStrictEqual([
        [{ datasetId: TEST_DATASET_ID, chains: TEST_CHAINS, expectedBinding }],
      ]);
    });

    it("records one consent with the sent count before waking the server", async () => {
      const services = createFakeServices();

      await _start({ services });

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

      expect(await _start({ services })).toStrictEqual(STARTED);
      expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
    });

    it("starts once and gives both presses the same outcome on a double press", async () => {
      const services = createFakeServices();

      const outcomes = await Promise.all([
        _start({ services }),
        _start({ services }),
      ]);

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

      const first = _start({ services });
      const second = _start({
        services: { ...services },
        expectedBinding: { ...expectedBinding },
      });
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
      await _start({ services });

      expect(await _start({ services })).toStrictEqual(STARTED);
      expect(await _start({ services: { ...services } })).toStrictEqual(
        STARTED,
      );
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
          _start({ services }),
          _start({ services, ...makeOverrides() }),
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
        recordConsent: vi.fn(rejectWith(new Error(PRIVATE_SENTINEL))),
      });

      expect(await _start({ services })).toStrictEqual(STARTED);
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
        startRun: vi.fn(rejectWith(new GeocodeStartRefusedError(refusal))),
      });

      expect(await _start({ services })).toStrictEqual({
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

      await _start({ services });

      expect(await _start({ services })).toStrictEqual(STARTED);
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
          startRun: vi.fn(rejectWith(error)),
        });

        expect(await _start({ services })).toStrictEqual({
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
        startRun: vi.fn(rejectWith(new BackgroundJobClientError("transient"))),
        refreshRunningJobs: vi.fn(() => {
          return search.promise;
        }),
      });

      const first = _start({ services });
      await vi.waitFor(() => {
        expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
      });
      const second = _start({ services });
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

      await _start({ services });

      expect(await _start({ services })).toStrictEqual(STARTED);
      expect(services.startRun).toHaveBeenCalledTimes(2);
    });

    it("reports the running jobs as not refreshed when looking for the run fails", async () => {
      const services = createFakeServices({
        startRun: vi.fn(rejectWith(new BackgroundJobClientError("transient"))),
        refreshRunningJobs: vi.fn(rejectWith(new Error(PRIVATE_SENTINEL))),
      });

      expect(await _start({ services })).toStrictEqual({
        kind: "failed",
        failure: { kind: "unknown", didRefreshRunningJobs: false },
      });
    });
  });
});
