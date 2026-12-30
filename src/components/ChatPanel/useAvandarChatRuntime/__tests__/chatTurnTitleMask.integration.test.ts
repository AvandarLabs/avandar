import "./chatTurnOwnership.setup";
// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { OFFLINE_MODEL_REQUIRED } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import { TurnOwnershipTracker } from "../dataAgentTurnHelpers/TurnOwnershipTracker";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";

/** The outer harness on a page where an offline turn titles with real names. */
function _makeDashboardsPageHarness(): ReturnType<
  typeof makeOuterEntryHarness
> {
  const harness = makeOuterEntryHarness();
  harness.pageContextRef.current = Model.make("ChatPageContext", {
    app: "dashboards",
  });
  return harness;
}

describe("the session title mask across offline turns", () => {
  it.each([true, false])(
    "keeps a newer hosted turn's mask when an overtaken offline fallback is refused, hasModels=%s",
    async (hasModels) => {
      setOuterAgentMode({ enabled: false, mode: "hosted", bundle: false });
      const harness = _makeDashboardsPageHarness();
      const gate = deferredOwnership<void>();
      outerEntry.post.mockImplementationOnce(async () => {
        await gate.promise;
        throw new TypeError("Failed to fetch");
      });
      outerEntry.offerFallback.mockImplementationOnce(async () => {
        outerEntry.bundle = hasModels;
        return true;
      });
      const older = harness.run("Older question");
      await vi.waitFor(() => {
        expect(outerEntry.post).toHaveBeenCalledTimes(1);
      });
      setOuterAgentMode({ enabled: true, mode: "hosted" });
      outerEntry.readPage.mockResolvedValueOnce({
        pageContext: {
          app: "dashboard",
          dashboard: { id: "newer", name: "Cases_Alice", tiles: [] },
        },
      });
      const question = "Newest question about Cases_Alice";
      const newer = await harness.run(question);
      const newerMask = harness.titleMaskRef.current;
      expect(newerMask?.("Cases_Alice")).toBe("[dashboard 1]");

      gate.resolve();
      const refused = await older;

      expect(outerEntry.offerFallback).toHaveBeenCalledTimes(1);
      expect.soft(harness.titleMaskRef.current).toBe(newerMask);
      expect.soft(refused.content).toEqual([]);
      expect
        .soft(OfflineAnswerMessage.isOfflineAnswer(refused.metadata))
        .toBe(false);
      expect(
        buildChatSessionTitleExcerpt({
          messages: [
            { role: "user", content: question },
            {
              role: "assistant",
              content: newer.content,
              metadata: newer.metadata,
            },
          ],
          mask: harness.titleMaskRef.current!,
          offlineAnswerText: OfflineAnswerMessage.hostedContent,
        }),
      ).toBe(
        "user: Newest question about [dashboard 1]\nassistant: Newest answer",
      );
    },
  );

  it("keeps a newer turn's mask when a claimed offline turn is stale at dispatch", async () => {
    setOuterAgentMode({ enabled: false, mode: "offline" });
    const harness = _makeDashboardsPageHarness();
    const newerMask = (text: string) => {
      return text.replaceAll("Cases_Alice", "[dashboard 1]");
    };
    // The sent-message event is logged after the last check before dispatch.
    vi.mocked(AnalyticsClient.logEvent).mockImplementationOnce(async () => {
      TurnOwnershipTracker.claimTurnAtAdapterEntry({
        workspaceId: harness.workspaceId,
        chatGeneration: 0,
      });
      harness.titleMaskRef.current = newerMask;
    });

    const stale = await harness.run("Older question");

    expect.soft(harness.titleMaskRef.current).toBe(newerMask);
    expect.soft(stale.content).toEqual([]);
    expect
      .soft(OfflineAnswerMessage.isOfflineAnswer(stale.metadata))
      .toBe(false);
    expect(outerEntry.offerFallback).not.toHaveBeenCalled();
  });

  it.each(["case design", "missing models"])(
    "titles an accepted %s offline reply with real names",
    async (kind) => {
      const isCaseDesign = kind === "case design";
      setOuterAgentMode({
        enabled: false,
        mode: "offline",
        bundle: isCaseDesign,
      });
      const harness = _makeDashboardsPageHarness();
      harness.sessionKindRef.current = isCaseDesign ? "case-design" : "data";

      const result = await harness.run("Older question");

      expect(result.content).toEqual([
        {
          type: "text",
          text: isCaseDesign ? "Case answer" : OFFLINE_MODEL_REQUIRED,
        },
      ]);
      expect(OfflineAnswerMessage.isOfflineAnswer(result.metadata)).toBe(true);
      expect(harness.titleMaskRef.current?.("Cases_Alice")).toBe("Cases_Alice");
    },
  );

  it.each(["chosen", "fallback"])(
    "titles an accepted %s offline data answer with its conversation's vault mask",
    async (origin) => {
      setOuterAgentMode({
        enabled: false,
        mode: origin === "chosen" ? "offline" : "hosted",
        bundle: origin === "chosen",
      });
      const harness = _makeDashboardsPageHarness();
      outerEntry.post.mockImplementationOnce(async () => {
        outerEntry.bundle = true;
        throw new TypeError("Failed to fetch");
      });

      const result = await harness.run("Older question");

      expect(result.content).toEqual([{ type: "text", text: "Older answer" }]);
      expect(OfflineAnswerMessage.isOfflineAnswer(result.metadata)).toBe(true);
      expect(harness.titleMaskRef.current).toBe(
        outerEntry.conversations[0]!.sqlVault.maskText,
      );
    },
  );

  it("leaves the mask unset for an offline case-design reply on the Data Explorer page", async () => {
    setOuterAgentMode({ enabled: false, mode: "offline" });
    const harness = makeOuterEntryHarness();
    harness.sessionKindRef.current = "case-design";

    const result = await harness.run("Older question");

    expect(OfflineAnswerMessage.isOfflineAnswer(result.metadata)).toBe(true);
    expect(harness.titleMaskRef.current).toBeUndefined();
  });
});
