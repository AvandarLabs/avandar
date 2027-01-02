import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobWakeError, SessionExpiredError } from "$/ServerApiClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { Logger } from "@/utils/Logger";
import { TEST_JOB_ID } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createFakeServices,
  makeAgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  STARTED,
  PRIVATE_SENTINEL,
  startTestRun,
  rejectWith,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/__tests__/startLocationsRun.fixtures";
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
      const services = createFakeServices({ wake: vi.fn(rejectWith(error)) });

      expect(await _start({ services })).toStrictEqual(STARTED);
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
        cancelRun: rejectWith(new BackgroundJobClientError("transient")),
      },
    ])(
      "says finding locations is not set up when $label and the run reads as cancelled",
      async ({ cancelRun }) => {
        const services = createFakeServices({
          wake: vi.fn(rejectWith(new JobWakeError(503))),
          cancelRun: vi.fn(cancelRun),
          isRunCancelled: vi.fn(async () => {
            return true;
          }),
        });

        expect(await _start({ services })).toStrictEqual({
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

      await _start({ services });

      expect(await _start({ services })).toStrictEqual(STARTED);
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
        isRunCancelled: rejectWith(new BackgroundJobClientError("forbidden")),
      },
      {
        label: "the owner changes during the cancel",
        cancelRun: rejectWith(new BackgroundJobClientError("stale")),
        isRunCancelled: rejectWith(new BackgroundJobClientError("stale")),
      },
    ])(
      "keeps the accepted run after a 503 when $label",
      async ({ cancelRun, isRunCancelled }) => {
        const services = createFakeServices({
          wake: vi.fn(rejectWith(new JobWakeError(503))),
          cancelRun: vi.fn(cancelRun),
          isRunCancelled: vi.fn(isRunCancelled),
        });

        expect(await _start({ services })).toStrictEqual(STARTED);
        expect(services.cancelRun).toHaveBeenCalledTimes(1);
        expect(services.isRunCancelled).toHaveBeenCalledTimes(1);
        expect(services.startRun).toHaveBeenCalledTimes(1);
        expect(services.recordConsent).toHaveBeenCalledTimes(1);
      },
    );
  });
});
