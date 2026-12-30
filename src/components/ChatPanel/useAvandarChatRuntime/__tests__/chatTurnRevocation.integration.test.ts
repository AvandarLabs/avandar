import "./chatTurnOwnership.setup";
// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { sleep } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { OFFLINE_MODEL_REQUIRED } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import {
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import { TurnOwnershipTracker } from "../dataAgentTurnHelpers/TurnOwnershipTracker";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";
import { makeOuterRecapChain } from "./chatTurnRecapAcrossModes.fixtures";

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

describe("outer ownership revocation while the successor is suspended", () => {
  it.each([false, true])(
    "waits for the revoked ask to settle before starting in the other map, firstOffline=%s",
    async (firstOffline) => {
      const harness = makeOuterEntryHarness();
      outerEntry.offline = firstOffline;
      const check = deferredOwnership<boolean>();
      const page = deferredOwnership<unknown>();
      outerEntry.readPage.mockResolvedValue({
        pageContext: {
          app: "dashboard",
          dashboard: {
            id: "current-dashboard",
            name: "Draft target",
            tiles: [],
          },
        },
      });
      harness.setModel((payload) => {
        return payload.includes("Canceled question")
          ? toolCallMessage("add_dashboard_block", {
              dashboard: firstOffline ? "Draft target" : "[dashboard 1]",
              block: { kind: "HeadingBlock", text: "Canceled heading" },
              summary: "Canceled edit",
            })
          : textMessage(
              payload.includes("Newest question")
                ? "Newest answer"
                : "Kept answer",
            );
      });
      const keptReply = await harness.run("Kept question");
      outerEntry.canEdit.mockReturnValueOnce(check.promise);
      const canceled = harness.run("Canceled question", [
        "Kept question",
        "Kept answer",
      ]);
      await vi.waitFor(() => {
        expect(outerEntry.canEdit).toHaveBeenCalledTimes(1);
      });
      outerEntry.offline = !firstOffline;
      outerEntry.readPage.mockReturnValueOnce(page.promise);
      const newest = harness.runMessages(
        makeOuterRecapChain({
          keptReply,
          status: { type: "running" },
        }),
      );
      await vi.waitFor(() => {
        expect(outerEntry.readPage).toHaveBeenCalledTimes(3);
      });
      page.resolve({ pageContext: { app: "data-explorer" } });
      await sleep(30);
      expect.soft(harness.agents).toHaveLength(1);
      expect
        .soft(
          harness.payloads.some((payload) => {
            return payload.includes("Newest question");
          }),
        )
        .toBe(false);
      check.resolve(true);
      const [oldResult, newResult] = await Promise.all([canceled, newest]);
      expect(oldResult.content).toEqual([]);
      expect(newResult.content).toEqual([
        { type: "text", text: "Newest answer" },
      ]);
      expect(harness.submit).not.toHaveBeenCalled();
    },
  );

  it.each([
    "consent",
    "dashboard",
    "offline dashboard",
    "hosted to offline",
    "offline to hosted",
  ])(
    "revokes the old %s effects before the successor page read settles",
    async (kind) => {
      const harness = makeOuterEntryHarness();
      const firstOffline =
        kind === "offline dashboard" || kind === "offline to hosted";
      outerEntry.offline = firstOffline;
      const gate = deferredOwnership<unknown>();
      const page = deferredOwnership<unknown>();
      let calledTool = false;
      harness.setModel((payload) => {
        if (payload.includes("Newest question")) {
          return textMessage("Newest answer");
        }
        if (payload.includes("Canceled question")) {
          if (calledTool) {
            return textMessage("Retired answer");
          }
          calledTool = true;
          return kind === "consent"
            ? toolCallMessage("lookup_values", {
                table: "t0",
                column: "status",
                values: [{ named: "Late approved value", forms: [] }],
                question: "Which value?",
              })
            : toolCallMessage("add_dashboard_block", {
                dashboard: firstOffline ? "Draft target" : "[dashboard 1]",
                block: { kind: "HeadingBlock", text: "Canceled heading" },
                summary: "Canceled edit",
              });
        }
        return textMessage("Kept answer");
      });
      if (kind !== "consent") {
        outerEntry.readPage.mockResolvedValue({
          pageContext: {
            app: "dashboard",
            dashboard: {
              id: "current-dashboard",
              name: "Draft target",
              tiles: [],
            },
          },
        });
      }
      const keptReply = await harness.run("Kept question");
      const keptTranscript = structuredClone(
        harness.agents[0]!.agent.state.messages,
      );
      if (kind === "consent") {
        outerEntry.consent.mockImplementation(
          (request: { context: string }) => {
            return request.context === "user_message_text"
              ? Promise.resolve({ approved: true })
              : gate.promise;
          },
        );
      } else {
        outerEntry.canEdit.mockReturnValueOnce(gate.promise);
      }
      const canceled = harness.run("Canceled question", [
        "Kept question",
        "Kept answer",
      ]);
      await vi.waitFor(() => {
        if (kind === "consent") {
          expect(
            outerEntry.consent.mock.calls.some(([request]) => {
              return request.context !== "user_message_text";
            }),
          ).toBe(true);
        } else {
          expect(outerEntry.canEdit).toHaveBeenCalledTimes(1);
        }
      });
      outerEntry.readPage.mockReturnValueOnce(page.promise);
      harness.pathnameRef.current = "/acme/newer";
      if (kind === "hosted to offline") {
        outerEntry.offline = true;
      }
      if (kind === "offline to hosted") {
        outerEntry.offline = false;
      }
      const newest = harness.runMessages(
        makeOuterRecapChain({
          keptReply,
          status: { type: "running" },
        }),
      );
      await vi.waitFor(() => {
        expect(outerEntry.readPage).toHaveBeenCalledTimes(3);
      });
      expect.soft(harness.agents[0]!.agent.abort).toHaveBeenCalledTimes(1);
      gate.resolve(kind === "consent" ? { approved: true } : true);
      expect.soft((await canceled).content).toEqual([]);
      expect.soft(outerEntry.conversations[0]!.lastAsk?.isKept).toBe(false);
      expect
        .soft(harness.agents[0]!.agent.state.messages)
        .toEqual(keptTranscript);
      expect.soft(harness.replies.at(-1)?.state.valuesSentToModel).toEqual([]);
      expect.soft(outerEntry.conversations[0]!.dashboardCards).toEqual([]);
      expect.soft(harness.submit).not.toHaveBeenCalled();
      expect.soft(harness.read()).toBe(harness.initial);
      expect
        .soft(
          harness.dispatch.setPendingClarification.mock.calls.filter(
            ([value]) => {
              return value !== undefined;
            },
          ),
        )
        .toEqual([]);
      page.resolve({ pageContext: { app: "data-explorer" } });
      expect((await newest).content).toEqual([
        { type: "text", text: "Newest answer" },
      ]);
      const nextPayload = harness.payloads.at(-1)!;
      expect.soft(nextPayload).not.toContain("Late approved value");
      expect.soft(nextPayload).not.toContain("Canceled question");
      expect.soft(nextPayload).not.toContain("Canceled heading");
      expect(JSON.parse(nextPayload)).toEqual([
        keptTranscript[0],
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `${outerEntry.offline ? "" : "<current_page>\nPage: Data Explorer\n</current_page>\n\n"}Earlier in this conversation:\nUser: Kept question\nAssistant: ${firstOffline && !outerEntry.offline ? OfflineAnswerMessage.hostedContent : "Kept answer"}\n\nNewest question`,
            },
          ],
          timestamp: expect.any(Number),
        },
      ]);
    },
  );
});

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
