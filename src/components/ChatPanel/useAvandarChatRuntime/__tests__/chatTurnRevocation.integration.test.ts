import "./chatTurnOwnership.setup";
// @vitest-environment happy-dom
import { sleep } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PAGE_UNCHANGED_BLOCK } from "$/agent/pageContext/buildAgentTurnText";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import {
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import {
  makeOuterEntryHarness,
  outerEntry,
} from "./chatTurnOwnership.fixtures";
import { makeOuterRecapChain } from "./chatTurnRecapAcrossModes.fixtures";

/** The page part of the newest question, per scenario. */
function _expectedPageText(kind: string): string {
  if (kind === "hosted to offline") {
    // An offline agent hears of an empty Data Explorer only after another page.
    return "";
  }
  return kind === "consent"
    ? `${PAGE_UNCHANGED_BLOCK}\n\n`
    : "<current_page>\nPage: Data Explorer\n</current_page>\n\n";
}

describe("outer ownership revocation while the successor is suspended", () => {
  beforeEach(() => {
    // Hosted history leaves out questions that needed consent and have none.
    outerEntry.detectBias.mockReturnValue({ hits: [] });
  });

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
      // A revoked ask stops waiting for its tools, so hold the ask itself.
      harness.holdAsksUntil(check.promise);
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
      const keptAsk = outerEntry.conversations[0]!.lastAsk;
      expect(keptAsk?.isKept).toBe(true);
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
      expect.soft(outerEntry.conversations[0]!.lastAsk).toEqual(keptAsk);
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
      // The same agent still holds the kept turn. The other mode's agent
      // reads it in a recap.
      const hasSwitchedMode = outerEntry.offline !== firstOffline;
      const recap = hasSwitchedMode
        ? `Earlier in this conversation:\nUser: Kept question\nAssistant: ${firstOffline ? OfflineAnswerMessage.hostedContent : "Kept answer"}\n\n`
        : "";
      expect.soft(nextPayload).not.toContain("Late approved value");
      expect.soft(nextPayload).not.toContain("Canceled question");
      expect.soft(nextPayload).not.toContain("Canceled heading");
      expect(JSON.parse(nextPayload)).toEqual([
        ...(hasSwitchedMode ? keptTranscript.slice(0, 1) : keptTranscript),
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `${_expectedPageText(kind)}${recap}Newest question`,
            },
          ],
          timestamp: expect.any(Number),
        },
      ]);
    },
  );
});
