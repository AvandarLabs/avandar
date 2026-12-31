import "./chatTurnOwnership.setup";
import { isDefined, makeMap, prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { clarificationAnswerToLine } from "$/utils/chat/clarificationAnswerFormat";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import {
  DATASET_REF,
  DATASET_TOKEN,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { textMessage } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";
import { makeOuterRecapChain } from "./chatTurnRecapAcrossModes.fixtures";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { MessageStatus } from "@assistant-ui/react";

const CANCELED_REF = {
  gadgetType: "dataset" as const,
  gadgetId: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
  subId: null,
};
const KEPT_QUESTION = `Kept question ${DATASET_TOKEN}`;
const CLARIFICATION = clarificationAnswerToLine({
  kind: "preset",
  value: "Selected option",
});

type RecapScenario = {
  name: string;
  status: MessageStatus;
  partial?: string;
  retry?: boolean;
  latest?: string;
  excluded: boolean;
};
const SCENARIOS: readonly RecapScenario[] = [
  {
    name: "drops an empty canceled exchange from the recap",
    status: { type: "incomplete", reason: "cancelled" },
    excluded: true,
  },
  {
    name: "drops an empty running exchange from the recap",
    status: { type: "running" },
    excluded: true,
  },
  {
    name: "sends a retried question once, as the latest message",
    status: { type: "incomplete", reason: "cancelled" },
    retry: true,
    excluded: false,
  },
  {
    name: "keeps the earlier question in the recap when answering a clarification",
    status: { type: "complete", reason: "stop" },
    latest: CLARIFICATION,
    excluded: false,
  },
  {
    name: "keeps a canceled exchange with a partial answer in the recap",
    status: { type: "incomplete", reason: "cancelled" },
    partial: "Partial answer",
    excluded: false,
  },
  {
    name: "keeps an exchange awaiting action in the recap",
    status: { type: "requires-action", reason: "tool-calls" },
    excluded: false,
  },
  {
    name: "keeps a failed exchange in the recap",
    status: {
      type: "incomplete",
      reason: "error",
      error: "Interrupted network",
    },
    excluded: false,
  },
];

function _installRecapGadgets(): void {
  outerEntry.loadGadgets.mockImplementation(
    async (refs: ReadonlyArray<typeof DATASET_REF>) => {
      return makeMap(refs, {
        keyFn: ChatMentionToken.buildRefKey,
        valueFn: (ref): AgentGadgetContext => {
          return {
            kind: "dataset",
            ref,
            name:
              ref.gadgetId === DATASET_REF.gadgetId
                ? "Kept context"
                : "Canceled context",
          };
        },
      });
    },
  );
}

function _expectedPrompt(options: {
  scenario: RecapScenario;
  firstOffline: boolean;
}): string {
  const { scenario, firstOffline } = options;
  const keptAnswer = firstOffline
    ? OfflineAnswerMessage.hostedContent
    : "Kept answer";
  const prefix = firstOffline
    ? "<current_page>\nPage: Data Explorer\n</current_page>\n\n"
    : "";
  const mention =
    scenario.retry || scenario.latest === CLARIFICATION
      ? '<mentioned>\nWhat each @ in the message refers to:\n@"Canceled context": Dataset "Canceled context", not queryable in this chat\n</mentioned>\n\n'
      : "";
  const includesCanceled = !scenario.excluded && !scenario.retry;
  const history = [
    `User: Kept question @"Kept context"`,
    `Assistant: ${keptAnswer}`,
    includesCanceled
      ? 'User: Canceled question @"Canceled context"'
      : undefined,
    includesCanceled && scenario.partial
      ? `Assistant: ${scenario.partial}`
      : undefined,
  ].filter(isDefined);
  const latest = scenario.retry
    ? 'Canceled question @"Canceled context"'
    : (scenario.latest ?? "Newest question");
  return `${prefix}${mention}Earlier in this conversation:\n${history.join("\n")}\n\n${latest}`;
}

describe.each([false, true])(
  "raw branch recap after switching modes, firstOffline=%s",
  (firstOffline) => {
    // `%s` keeps the full claim, which Vitest truncates under `$name`.
    it.each(
      SCENARIOS.map((scenario) => {
        return [scenario.name, scenario] as const;
      }),
    )("%s", async (_claim, scenario) => {
      setOuterAgentMode({
        enabled: true,
        mode: firstOffline ? "offline" : "hosted",
      });
      const harness = makeOuterEntryHarness();
      // A hosted recap leaves out offline questions that needed consent.
      outerEntry.detectBias.mockReturnValue({ hits: [] });
      _installRecapGadgets();
      harness.setModel(() => {
        return textMessage("Kept answer");
      });
      const keptReply = await harness.run(KEPT_QUESTION);
      expect(keptReply.content).toEqual([
        { type: "text", text: "Kept answer" },
      ]);
      const firstContext = JSON.parse(harness.payloads[0]!)[0];
      outerEntry.loadGadgets.mockClear();
      const messages = makeOuterRecapChain({
        keptReply,
        status: scenario.status,
        partial: scenario.partial,
        retry: scenario.retry,
        keptQuestion: KEPT_QUESTION,
        canceledQuestion: `Canceled question ${ChatMentionToken.buildToken(CANCELED_REF)}`,
        latestQuestion: scenario.latest,
      });
      expect(messages.map(prop("id"))).toEqual(
        scenario.retry ? ["u1", "a1", "u2"] : ["u1", "a1", "u2", "a2", "u3"],
      );
      if (!scenario.retry) {
        expect(messages[3]?.status).toEqual(scenario.status);
      }
      setOuterAgentMode({
        enabled: true,
        mode: firstOffline ? "hosted" : "offline",
      });
      harness.setModel(() => {
        return textMessage("Fresh answer");
      });
      await harness.runMessages(messages);
      const payload = harness.payloads.at(-1)!;
      const prompt = _expectedPrompt({ scenario, firstOffline });
      expect(JSON.parse(payload)).toEqual([
        firstContext,
        {
          role: "user",
          content: [{ type: "text", text: prompt }],
          timestamp: expect.any(Number),
        },
      ]);
      expect(outerEntry.loadGadgets).toHaveBeenCalledWith(
        scenario.excluded ? [DATASET_REF] : [DATASET_REF, CANCELED_REF],
      );
      expect(prompt.match(/Kept question/g)).toHaveLength(1);
      if (scenario.excluded) {
        expect(payload).not.toMatch(/Canceled question|Canceled context/);
        expect(payload).not.toContain(CANCELED_REF.gadgetId);
      } else {
        expect(prompt.match(/Canceled question/g)).toHaveLength(1);
      }
      expect(
        prompt.split(
          firstOffline ? OfflineAnswerMessage.hostedContent : "Kept answer",
        ),
      ).toHaveLength(2);
      if (firstOffline) {
        expect(payload).not.toContain("Kept answer");
      }
    });
  },
);
