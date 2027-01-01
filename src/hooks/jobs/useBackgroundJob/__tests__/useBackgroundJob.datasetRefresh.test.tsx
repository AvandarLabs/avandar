/**
 * Tests that a finished run makes its watchers read the dataset again, once,
 * and only for the person who is still signed in.
 */
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  advanceTimers,
  configureWebJobTransport,
  createJobTestContext,
  DATASET_A_ID,
  getDatasetOutcomeKeys,
  JOB_1_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  settleDeferred,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { JobTestContext } from "./useBackgroundJob.fixtures";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

/**
 * Signs in on the web, where a job read answers `getRow()`, and shows the
 * dataset's found locations. Access to the dataset waits on `access`.
 */
async function _watchDatasetOnWeb(
  options: Readonly<{
    context: Readonly<JobTestContext>;
    getRow: () => BackgroundJob.T<"DBRead">;
  }>,
) {
  const { context, getRow } = options;
  configureWebJobTransport({
    userId: USER_A_ID,
    onFetch: async () => {
      return new Response(JSON.stringify([getRow()]), { status: 200 });
    },
  });
  LocationReadScope.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", USER_A_ID);
  await context.harness.activateUser({ userId: USER_A_ID });
  const access = makeDeferred<LocationReadScopeTicket>();
  const authorize = vi
    .spyOn(LocationReadScope, "authorizeDatasetRead")
    .mockReturnValue(access.promise);
  const readFound = vi.fn(async () => {
    return [];
  });
  const hide = new QueryObserver(context.queryClient, {
    queryKey: getDatasetOutcomeKeys(DATASET_A_ID).foundKey,
    queryFn: readFound,
    staleTime: Infinity,
  }).subscribe(() => {});
  const allowed = LocationReadScope.capture({
    userId: USER_A_ID as User.Id,
    workspaceId: makeJobModel().workspaceId,
    datasetId: DATASET_A_ID,
    platform: "web",
  });
  return { access, allowed, authorize, hide, readFound };
}

describe("useBackgroundJob dataset refresh after a run", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    resetAllJobTestSingletons();
  });
  afterEach(() => {
    resetAllJobTestSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([
    { seen: "already finished", firstStatus: "succeeded" },
    { seen: "running and then finished", firstStatus: "running" },
  ] as const)(
    "reads the dataset again once when two watchers see a run $seen",
    async ({ firstStatus }) => {
      const context = createJobTestContext();
      let row =
        firstStatus === "running"
          ? makeRunningRow()
          : makeJobRow({ status: firstStatus });
      const { access, allowed, authorize, hide, readFound } =
        await _watchDatasetOnWeb({
          context,
          getRow: () => {
            return row;
          },
        });

      const first = context.mountJob(JOB_1_ID);
      const second = context.mountJob(JOB_1_ID);
      await advanceTimers(0);
      row = makeJobRow({ status: "succeeded" });
      await advanceTimers(2_000);
      await settleDeferred(access, allowed);

      expect(first.result.current.job?.status).toBe("succeeded");
      expect(second.result.current.job?.status).toBe("succeeded");
      expect(authorize).toHaveBeenCalledTimes(1);
      expect(readFound).toHaveBeenCalledTimes(2);
      expect(context.onError).not.toHaveBeenCalled();
      hide();
      first.unmount();
      second.unmount();
    },
  );

  it("does not read the dataset again after another person signs in", async () => {
    const context = createJobTestContext();
    const { access, allowed, authorize, hide, readFound } =
      await _watchDatasetOnWeb({
        context,
        getRow: () => {
          return makeJobRow({ status: "succeeded" });
        },
      });
    const hook = context.mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(authorize).toHaveBeenCalledTimes(1);

    configureWebJobTransport({
      userId: USER_B_ID,
      onFetch: async () => {
        return new Response("[]", { status: 200 });
      },
    });
    await context.harness.activateUser({ userId: USER_B_ID });
    await settleDeferred(access, allowed);

    expect(readFound).toHaveBeenCalledTimes(1);
    expect(context.onError).not.toHaveBeenCalled();
    hide();
    hook.unmount();
  });
});
