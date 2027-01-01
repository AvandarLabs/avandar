// @vitest-isolate
/**
 * Live `globalThis.electrobun` bridge removal, timeout suspension, and bridge
 * replacement recovery tests for desktop `JobTransport` and `JobSession`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  readReadyTicket,
  USER_A_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import type { IpcBridge } from "$/platform/ipc/client.ts";
import type {
  DesktopSession,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  ReplyEnvelope,
  RequestEnvelope,
} from "$/platform/ipc/envelopes.ts";

function _createLiveDesktopBridge(options: {
  sessionReply: () => DesktopSession;
  executeReply: () => JobReply | undefined;
}): { bridge: IpcBridge; sentChannels: string[] } {
  const listeners = new Map<string, (msg: unknown) => void>();
  const sentChannels: string[] = [];
  return {
    sentChannels,
    bridge: {
      once: (channel, callback, requestId) => {
        const key = `${channel}:${requestId ?? ""}`;
        listeners.set(key, callback);
        return () => {
          listeners.delete(key);
        };
      },
      send: (channel, message) => {
        sentChannels.push(channel);
        const env = message as RequestEnvelope;
        const result =
          channel === BackgroundJobContracts.session.name
            ? options.sessionReply()
            : options.executeReply();
        if (result === undefined) {
          return;
        }
        queueMicrotask(() => {
          listeners.get(`${channel}.reply:${env.id}`)?.({
            id: env.id,
            ok: true,
            result,
          } satisfies ReplyEnvelope);
        });
      },
    },
  };
}

describe("JobTransport live desktop bridge loss and replacement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    __setIpcBridgeForTests(undefined);
    delete (globalThis as { electrobun?: unknown }).electrobun;
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
  });

  afterEach(() => {
    delete (globalThis as { electrobun?: unknown }).electrobun;
    __setIpcBridgeForTests(undefined);
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    vi.useRealTimers();
  });

  const configureLiveDesktop = (): void => {
    const yes = () => {
      return true;
    };
    const desktopPlatform = async () => {
      return "desktop" as const;
    };
    JobSession.__configureForTests({
      now: Date.now,
      isOnline: yes,
      isDesktopHost: yes,
      waitForPlatform: desktopPlatform,
    });
    JobTransport.__configureForTests({
      isOnline: yes,
      isDesktop: yes,
      isDesktopHost: yes,
      waitForPlatform: desktopPlatform,
      desktopIpcTimeoutMs: 500,
    });
  };

  it("suspends with session failure on bridge-loss timeout and recovers onto replacement bridge B", async () => {
    const onlineSession = (): DesktopSession => {
      return {
        kind: "session",
        owner: { userId: USER_A_ID, generation: 1 },
        mode: "online",
        expiresAt: Date.now() + 60_000,
      };
    };
    const bridgeA = _createLiveDesktopBridge({
      sessionReply: onlineSession,
      executeReply: () => {
        return undefined;
      },
    });
    const bridgeB = _createLiveDesktopBridge({
      sessionReply: onlineSession,
      executeReply: () => {
        return { kind: "accepted", status: 204, data: null };
      },
    });

    const host = globalThis as { electrobun?: unknown };
    host.electrobun = bridgeA.bridge;
    configureLiveDesktop();

    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket1 = readReadyTicket();

    const pending = JobTransport.execute({ kind: "wake" }, ticket1);
    await Promise.resolve();
    expect(bridgeA.sentChannels).toContain(BackgroundJobContracts.execute.name);

    delete host.electrobun;
    await vi.advanceTimersByTimeAsync(600);

    await expect(pending).resolves.toEqual({
      kind: "failure",
      reason: "session",
      status: 0,
      data: null,
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    const bridgeACallsAfterLoss = bridgeA.sentChannels.length;
    host.electrobun = bridgeB.bridge;
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("ready");

    const recoveredReply = await JobTransport.execute(
      { kind: "wake" },
      readReadyTicket(),
    );
    expect(recoveredReply).toEqual({
      kind: "accepted",
      status: 204,
      data: null,
    });
    expect(bridgeB.sentChannels).toContain(BackgroundJobContracts.session.name);
    expect(
      bridgeB.sentChannels.filter((channel) => {
        return channel === BackgroundJobContracts.execute.name;
      }),
    ).toEqual([BackgroundJobContracts.execute.name]);
    expect(bridgeA.sentChannels).toHaveLength(bridgeACallsAfterLoss);
  });

  it("keeps ordinary timeout as network failure while live bridge remains available", async () => {
    const bridgeA = _createLiveDesktopBridge({
      sessionReply: () => {
        return {
          kind: "session",
          owner: { userId: USER_A_ID, generation: 1 },
          mode: "online",
          expiresAt: Date.now() + 60_000,
        };
      },
      executeReply: () => {
        return undefined;
      },
    });
    const host = globalThis as { electrobun?: unknown };
    host.electrobun = bridgeA.bridge;
    configureLiveDesktop();

    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();

    const pending = JobTransport.execute({ kind: "wake" }, readReadyTicket());
    await vi.advanceTimersByTimeAsync(600);

    await expect(pending).resolves.toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
  });
});
