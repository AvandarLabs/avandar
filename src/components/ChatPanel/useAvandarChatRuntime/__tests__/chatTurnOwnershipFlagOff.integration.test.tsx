import "./chatTurnOwnership.setup";
import { describe, expect, it, vi } from "vitest";
import { DATASET_TOKEN } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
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
  "default hosted flag off in %s mode",
  (mode) => {
    it("approves matched values on device without introducing hosted consent", async () => {
      setOuterAgentMode({ enabled: false, mode });
      const harness = makeOuterEntryHarness();
      let calledTool = false;
      harness.setModel(() => {
        if (calledTool) {
          return textMessage("Local result");
        }
        calledTool = true;
        return toolCallMessage("lookup_values", {
          table: "t0",
          column: "status",
          values: [{ named: "Late approved value", forms: [] }],
          question: "Which value?",
        });
      });
      const result = await harness.run("Look up a status");
      expect(result.content).toEqual([{ type: "text", text: "Local result" }]);
      expect(harness.replies.at(-1)?.state.valuesSentToModel).toEqual([
        "Late approved value",
      ]);
      expect(
        outerEntry.consent.mock.calls.filter(([request]) => {
          return request.context !== "user_message_text";
        }),
      ).toEqual([]);
    });

    it.each(["gadget", "consent"])(
      "keeps only the newer ask while older %s setup is pending",
      async (phase) => {
        setOuterAgentMode({ enabled: false, mode });
        const harness = makeOuterEntryHarness();
        const gate = deferredOwnership<unknown>();
        const question =
          phase === "gadget"
            ? `Older question ${DATASET_TOKEN}`
            : "Older question";
        if (phase === "gadget") {
          outerEntry.loadGadgets.mockReturnValueOnce(gate.promise);
        } else {
          outerEntry.consent.mockReturnValueOnce(gate.promise);
        }
        expect(harness.contextTrayRef.current).toEqual([]);
        expect(DataAgentFeature.isEnabled()).toBe(false);
        const older = harness.run(question);
        await vi.waitFor(() => {
          expect(
            phase === "gadget" ? outerEntry.loadGadgets : outerEntry.consent,
          ).toHaveBeenCalledTimes(1);
        });
        const newer = await harness.run("Newest question");
        gate.resolve(phase === "gadget" ? new Map() : { approved: true });
        expect((await older).content).toEqual([]);
        expect(newer.content).toEqual([
          { type: "text", text: "Newest answer" },
        ]);
        expect(
          harness.agents.flatMap((agent) => {
            return vi.mocked(agent.ask).mock.calls;
          }),
        ).toHaveLength(1);
        expect(outerEntry.post).not.toHaveBeenCalled();
      },
    );
  },
);

it("keeps the flag-off local case session on its existing pipeline", async () => {
  setOuterAgentMode({ enabled: false, mode: "offline" });
  const harness = makeOuterEntryHarness();
  harness.sessionKindRef.current = "case-design";
  const result = await harness.run("Design a case");
  expect(result.content).toEqual([{ type: "text", text: "Case answer" }]);
  expect(outerEntry.runCase).toHaveBeenCalledTimes(1);
  expect(harness.agents).toHaveLength(0);
});
