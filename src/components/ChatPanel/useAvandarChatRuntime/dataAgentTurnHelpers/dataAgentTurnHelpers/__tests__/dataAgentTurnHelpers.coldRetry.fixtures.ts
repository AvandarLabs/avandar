import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createAgentConversation } from "../../createConversationAgentHost/createConversationAgentHost";
import { buildAgentTurnInputs } from "../../buildAgentTurnInputs";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import { makeOwnershipTurn } from "./dataAgentTurnHelpers.ownership.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { MODEL, scriptedStream, textMessage, toolCallMessage, createEndingStreamFn } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import type { DataAgentConversation } from "../../dataAgentConversation.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Unique stored and latest strings for exact request occurrence assertions. */
export const COLD_THREAD = ["Stored user U1", "Stored assistant A1", "Cold latest U2"] as const;
export const COLD_LATE_VALUE = "Late approved private status";

/** Real conversation host and Pi stream, with only device reads/model output stubbed. */
export function makeColdRetryHarness(first: "lookup" | "kept" | "error") {
  const conversations = new Map<string, DataAgentConversation>();
  const workspaceId = `cold-retry-${crypto.randomUUID()}` as Workspace.Id;
  const datasets = [{ id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", name: "Cases", columns: [{ name: "status", dataType: "VARCHAR" }] }];
  const payloads: string[] = [];
  const buildContexts: boolean[] = [];
  let conversation!: DataAgentConversation;
  let calls = 0;
  const run = (thread: readonly string[], signal?: AbortSignal) => {
    const turn = makeOwnershipTurn({
      workspaceId, chatGeneration: 0, abortSignal: signal,
      currentUser: createPartialDoubleForTest<User.T>({ id: "user-1" }),
      apiMessages: thread.map((content, i) => { return { __type: "ChatClientMessage", role: i % 2 === 0 ? "user" : "assistant", content }; }),
    });
    return askConversationDataAgent({
      conversations, turn,
      buildTurnInputs: (current, context) => {
        buildContexts.push(Boolean(context?.isNew));
        return buildAgentTurnInputs({ conversation: current, turn, datasets, privacy: "hosted", isNewConversation: context?.isNew });
      },
      createConversation: async (turnRef) => {
        conversation = createAgentConversation({
          turnRef, datasets,
          createDataAgent: (host) => {
            vi.spyOn(host, "readColumnValues").mockResolvedValue([COLD_LATE_VALUE]);
            const aborted = createEndingStreamFn("aborted");
            const failed = createEndingStreamFn("error", "Model unavailable");
            return createDataAgent({
              datasets, host, today: "2026-12-22", policy: { primary: { model: MODEL, thinkingLevel: "off" } },
              streamFn: (...args) => {
                payloads.push(JSON.stringify(args[1].messages));
                calls += 1;
                if (args[2]?.signal?.aborted) { return aborted(...args); }
                if (calls === 1 && first === "error") { return failed(...args); }
                const message = calls === 1 && first === "lookup"
                  ? toolCallMessage("lookup_values", { table: "t0", column: "status", values: [{ named: COLD_LATE_VALUE, forms: [] }], question: "Which status?" })
                  : textMessage(calls === 1 ? "Kept cold answer" : "Retry answer");
                return scriptedStream([message])(...args);
              },
            });
          },
        });
        return conversation;
      },
    });
  };
  return { run, payloads, buildContexts, readConversation: () => { return conversation; } };
}
