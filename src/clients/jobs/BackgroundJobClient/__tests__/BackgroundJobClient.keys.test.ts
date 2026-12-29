/*
 * Unit tests for `BackgroundJobClient` public surface boundaries,
 * `BackgroundJobKeys` isolation and immutability, and persistence opt-out.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  initJobTestSession,
  JOB_1_ID,
  PRIVATE_SENTINEL,
  readReadyTicket,
  resetJobTestState,
  USER_A_ID,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { BackgroundJobClient } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

describe("BackgroundJobClient surface and BackgroundJobKeys", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it("exposes only the client name and four direct methods publicly", () => {
    expect(BackgroundJobClient.getClientName()).toBe("BackgroundJobClient");
    expect(Object.keys(BackgroundJobClient).sort()).toEqual([
      "cancel",
      "getById",
      "getClientName",
      "getUnfinishedForCurrentUser",
      "wake",
    ]);
  });

  it(
    "keeps key ownership across same-session pause and splits generations",
    async () => {
      const beforePause = await initJobTestSession();
      JobSession.suspend(beforePause);
      await JobSession.recheck();
      const afterPause = readReadyTicket();

      expect(afterPause.revision).not.toBe(beforePause.revision);
      expect(BackgroundJobKeys.byId(afterPause.scope, JOB_1_ID)).toEqual(
        BackgroundJobKeys.byId(beforePause.scope, JOB_1_ID),
      );

      JobSession.observe("SIGNED_OUT", undefined);
      const nextGen = await initJobTestSession();
      expect(BackgroundJobKeys.byId(beforePause.scope, JOB_1_ID)).not.toEqual(
        BackgroundJobKeys.byId(nextGen.scope, JOB_1_ID),
      );
    },
  );

  it(
    "separates keys across users, platforms, and desktop main generations",
    async () => {
      const webTicket = await initJobTestSession();
      const deskGen2 = await initJobTestSession({
        callIpcExecute: vi.fn<() => Promise<JobReply>>(),
        mainGeneration: 2,
      });
      if (deskGen2.scope.platform !== "desktop") {
        throw new Error("Expected desktop scope.");
      }
      const deskMainGen3: JobScope = {
        ...deskGen2.scope,
        mainGeneration: 3,
      };
      const webSameGenScope: JobScope = {
        platform: "web",
        userId: USER_A_ID,
        generation: deskGen2.scope.generation,
      };
      const userBScope: JobScope = {
        platform: "web",
        userId: USER_B_ID,
        generation: 1,
      };
      const userAScope: JobScope = {
        platform: "web",
        userId: USER_A_ID,
        generation: 1,
      };

      expect(BackgroundJobKeys.scope(webTicket.scope)).toEqual([
        "BackgroundJobClient",
        webTicket.scope,
      ]);
      expect(BackgroundJobKeys.scope(deskGen2.scope)).toEqual([
        "BackgroundJobClient",
        {
          platform: "desktop",
          userId: USER_A_ID,
          generation: deskGen2.scope.generation,
          mainGeneration: 2,
        },
      ]);
      expect(BackgroundJobKeys.unfinished(webTicket.scope)).toEqual([
        "BackgroundJobClient",
        webTicket.scope,
        "getUnfinishedForCurrentUser",
      ]);
      expect(BackgroundJobKeys.byId(userAScope, JOB_1_ID)).not.toEqual(
        BackgroundJobKeys.byId(userBScope, JOB_1_ID),
      );
      expect(BackgroundJobKeys.byId(webSameGenScope, JOB_1_ID)).not.toEqual(
        BackgroundJobKeys.byId(deskGen2.scope, JOB_1_ID),
      );
      expect(BackgroundJobKeys.byId(deskGen2.scope, JOB_1_ID)).not.toEqual(
        BackgroundJobKeys.byId(deskMainGen3, JOB_1_ID),
      );
      expect(BackgroundJobKeys.unfinished(deskGen2.scope)).not.toEqual(
        BackgroundJobKeys.unfinished(deskMainGen3),
      );
    },
  );

  it(
    "strips non-identity fields, freezes nested keys, and disables persistence",
    async () => {
      const { scope } = await initJobTestSession();
      const keyA = BackgroundJobKeys.byId(scope, JOB_1_ID);
      const leaky = {
        ...scope,
        token: PRIVATE_SENTINEL,
        email: "user@example.test",
        revision: 9,
      } as JobScope;

      expect(BackgroundJobKeys.byId(leaky, JOB_1_ID)).toEqual(keyA);
      expect(
        JSON.stringify(BackgroundJobKeys.byId(leaky, JOB_1_ID)),
      ).not.toContain(PRIVATE_SENTINEL);
      expect(Object.isFrozen(keyA)).toBe(true);
      expect(Object.isFrozen(keyA[1])).toBe(true);
      expect(Object.isFrozen(keyA[3])).toBe(true);
      expect(Object.isFrozen(BACKGROUND_JOB_QUERY_META)).toBe(true);
      expect(BACKGROUND_JOB_QUERY_META).toEqual({ persist: false });
    },
  );
});
