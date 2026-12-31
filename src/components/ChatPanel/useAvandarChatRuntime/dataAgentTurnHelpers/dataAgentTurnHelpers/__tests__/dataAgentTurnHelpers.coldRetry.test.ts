// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import * as BoundaryConsent from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import {
  COLD_THREAD,
  COLD_LATE_VALUE,
  makeColdRetryHarness,
} from "./dataAgentTurnHelpers.coldRetry.fixtures";
import { deferredOwnership } from "./dataAgentTurnHelpers.ownership.fixtures";

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("cold first-ask recap commitment through the real Pi request", () => {
  it("does not turn a canceled first exchange into a recap when no kept prefix existed", async () => {
    const consent = deferredOwnership<BoundaryConsent.CrossBoundaryResult>();
    vi.spyOn(
      BoundaryConsent,
      "decideIfDataCanCrossBoundary",
    ).mockReturnValueOnce(consent.promise);
    const harness = makeColdRetryHarness("lookup");
    const abort = new AbortController();
    const first = harness.run([COLD_THREAD[2]], abort.signal);
    await vi.waitFor(() => {
      expect(
        BoundaryConsent.decideIfDataCanCrossBoundary,
      ).toHaveBeenCalledTimes(1);
    });
    const prefix = harness.readConversation().initialRecapPrefix;
    abort.abort();
    consent.resolve(
      createPartialDoubleForTest<
        Extract<BoundaryConsent.CrossBoundaryResult, { approved: true }>
      >({ approved: true }),
    );
    await expect(first).resolves.toEqual({
      content: [],
      status: { type: "incomplete", reason: "cancelled" },
    });
    expect(harness.readConversation().initialRecapPrefix).toBe(prefix);
    await harness.run([COLD_THREAD[2], "Canceled placeholder", "Successor U3"]);
    const payload = harness.payloads.at(-1)!;
    expect.soft(payload).not.toContain(COLD_THREAD[2]);
    expect.soft(payload).not.toContain("Canceled placeholder");
    expect(payload.split("Successor U3")).toHaveLength(2);
  });

  it("rebuilds U1, A1 and U2 exactly once after Stop during lookup consent", async () => {
    const consent = deferredOwnership<BoundaryConsent.CrossBoundaryResult>();
    const consentSpy = vi
      .spyOn(BoundaryConsent, "decideIfDataCanCrossBoundary")
      .mockReturnValueOnce(consent.promise);
    const harness = makeColdRetryHarness("lookup");
    const abort = new AbortController();
    const first = harness.run(COLD_THREAD, abort.signal);
    await vi.waitFor(() => {
      expect(consentSpy).toHaveBeenCalledTimes(1);
    });
    const prefix = harness.readConversation().initialRecapPrefix;
    abort.abort();
    consent.resolve(
      createPartialDoubleForTest<
        Extract<BoundaryConsent.CrossBoundaryResult, { approved: true }>
      >({ approved: true }),
    );
    await expect(first).resolves.toEqual({
      content: [],
      status: { type: "incomplete", reason: "cancelled" },
    });
    expect(harness.readConversation().initialRecapPrefix).toBe(prefix);
    expect(harness.readConversation().hasCommittedInitialRecap).toBeFalsy();
    const retry = await harness.run(COLD_THREAD);
    expect(retry.content).toEqual([{ type: "text", text: "Retry answer" }]);
    const payload = harness.payloads.at(-1)!;
    COLD_THREAD.forEach((text) => {
      expect(payload.split(text)).toHaveLength(2);
    });
    expect(payload).not.toContain(COLD_LATE_VALUE);
    expect(payload).not.toContain('"role":"toolResult"');
    expect(harness.buildContexts).toEqual([true, true]);
    expect(harness.readConversation().hasCommittedInitialRecap).toBe(true);
    expect(harness.readConversation().initialRecapPrefix).toBeUndefined();
    expect(harness.readConversation().lastAsk?.isKept).toBe(true);
  });

  it("does not duplicate the committed first recap on a kept follow-up", async () => {
    const harness = makeColdRetryHarness("kept");
    await harness.run(COLD_THREAD);
    await harness.run([...COLD_THREAD, "Kept cold answer", "Follow-up U3"]);
    const payload = harness.payloads.at(-1)!;
    [...COLD_THREAD, "Follow-up U3"].forEach((text) => {
      expect(payload.split(text)).toHaveLength(2);
    });
    expect(harness.buildContexts).toEqual([true, false]);
  });

  it("commits a retained recap after a non-abort model failure without repeating it", async () => {
    const harness = makeColdRetryHarness("error");
    await expect(harness.run(COLD_THREAD)).rejects.toThrow("Model unavailable");
    expect.soft(harness.readConversation().hasCommittedInitialRecap).toBe(true);
    await harness.run(COLD_THREAD);
    const payload = harness.payloads.at(-1)!;
    expect.soft(harness.buildContexts).toEqual([true, false]);
    expect(payload.split(COLD_THREAD[0])).toHaveLength(2);
    expect(payload.split(COLD_THREAD[1])).toHaveLength(2);
  });
});
