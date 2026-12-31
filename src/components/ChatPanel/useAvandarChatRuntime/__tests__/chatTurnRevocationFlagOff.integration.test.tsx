import "./chatTurnOwnership.setup";
import { describe, expect, it, vi } from "vitest";
import { DATASET_TOKEN } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import {
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";

describe.each(["offline", "disconnected"] as const)(
  "default flag-off %s successor at outer entry",
  (mode) => {
    it.each(["dashboard", "matched consent"])(
      "revokes an active %s effect before the successor's inline mention loads",
      async (kind) => {
        setOuterAgentMode({
          enabled: kind === "matched consent",
          mode: kind === "matched consent" ? "hosted" : mode,
        });
        // Hosted history leaves out questions that needed consent.
        outerEntry.detectBias.mockReturnValue({ hits: [] });
        const harness = makeOuterEntryHarness();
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
        let calledTool = false;
        harness.setModel((payload) => {
          if (payload.includes("Newest question")) {
            return textMessage("Newest answer");
          }
          if (payload.includes("Canceled question") && !calledTool) {
            calledTool = true;
            return kind === "matched consent"
              ? toolCallMessage("lookup_values", {
                  table: "t0",
                  column: "status",
                  values: [{ named: "Late approved value", forms: [] }],
                  question: "Which value?",
                })
              : toolCallMessage("add_dashboard_block", {
                  dashboard: "Draft target",
                  block: { kind: "HeadingBlock", text: "Canceled heading" },
                  summary: "Canceled edit",
                });
          }
          return textMessage("Kept answer");
        });
        await harness.run("Kept question");
        const kept = structuredClone(harness.agents[0]!.agent.state.messages);
        const keptAsk = outerEntry.conversations[0]!.lastAsk;
        expect(keptAsk?.isKept).toBe(true);
        const effect = deferredOwnership<boolean>();
        if (kind === "matched consent") {
          outerEntry.consent.mockImplementation(
            (request: { context: string }) => {
              return request.context === "user_message_text"
                ? Promise.resolve({ approved: true })
                : effect.promise.then((approved) => {
                    return { approved };
                  });
            },
          );
        } else {
          outerEntry.canEdit.mockReturnValueOnce(effect.promise);
        }
        const canceled = harness.run("Canceled question", [
          "Kept question",
          "Kept answer",
        ]);
        await vi.waitFor(() => {
          if (kind === "matched consent") {
            expect(
              outerEntry.consent.mock.calls.some(([request]) => {
                return request.context !== "user_message_text";
              }),
            ).toBe(true);
          } else {
            expect(outerEntry.canEdit).toHaveBeenCalledTimes(1);
          }
        });
        const controller = outerEntry.conversations[0]!.activeAskController!;
        setOuterAgentMode({ enabled: false, mode });
        const setup = deferredOwnership<unknown>();
        outerEntry.loadGadgets.mockReturnValueOnce(setup.promise);
        const newest = harness.run(`Newest question ${DATASET_TOKEN}`, [
          "Kept question",
          "Kept answer",
        ]);
        await vi.waitFor(() => {
          expect(outerEntry.loadGadgets).toHaveBeenCalledTimes(1);
        });
        expect.soft(controller.signal.aborted).toBe(true);
        expect.soft(harness.agents[0]!.agent.abort).toHaveBeenCalledTimes(1);
        effect.resolve(true);
        expect.soft((await canceled).content).toEqual([]);
        expect.soft(harness.submit).not.toHaveBeenCalled();
        expect.soft(harness.read()).toBe(harness.initial);
        expect.soft(outerEntry.conversations[0]!.lastAsk).toEqual(keptAsk);
        expect.soft(outerEntry.conversations[0]!.dashboardCards).toEqual([]);
        expect
          .soft(harness.replies.at(-1)?.state.valuesSentToModel)
          .toEqual([]);
        expect.soft(harness.replies.at(-1)?.state.questions).toEqual([]);
        expect.soft(harness.agents[0]!.agent.state.messages).toEqual(kept);
        setup.resolve(new Map());
        expect((await newest).content).toEqual([
          { type: "text", text: "Newest answer" },
        ]);
        expect(harness.payloads.at(-1)).not.toMatch(
          /Canceled question|Canceled heading|Late approved value/,
        );
      },
    );
  },
);
