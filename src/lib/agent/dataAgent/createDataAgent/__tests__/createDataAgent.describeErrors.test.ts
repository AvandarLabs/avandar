import { describe, expect, it, vi } from "vitest";
import {
  createAssistantMessage,
  HOST,
  MODEL,
  scriptedStream,
  textMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type {
  AssistantMessage,
  ToolResultMessage,
} from "@earendil-works/pi-ai";

const UNKNOWN_ALIAS =
  "Unknown table alias. Use an exact table alias listed under DATASETS.";
const UNKNOWN_COLUMN =
  "Unknown column name. Use the exact column names listed under DATASETS.";
const UNAVAILABLE =
  "Column details are not available right now. Carry on without them: use lookup_values for a value the user named, or ask_user.";

function _describeCall({
  table,
  columns,
  id = "invalid-call",
}: {
  table: string;
  columns: string[];
  id?: string;
}): AssistantMessage {
  return createAssistantMessage(
    [
      {
        type: "toolCall",
        id,
        name: "describe_columns",
        arguments: { table, columns, labels: true },
      },
    ],
    "toolUse",
  );
}

function _createAgent({
  messages,
  readColumnDetails,
}: {
  messages: readonly AssistantMessage[];
  readColumnDetails: NonNullable<DataAgentHost["readColumnDetails"]>;
}): {
  agent: ReturnType<typeof createDataAgent>;
  requests: ToolResultMessage[][];
} {
  const requests: ToolResultMessage[][] = [];
  const stream = scriptedStream([...messages, textMessage("Done.")]);
  const agent = createDataAgent({
    datasets: [
      {
        id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
        name: "Requests",
        columns: [{ name: "Estado", dataType: "varchar" }],
      },
    ],
    host: {
      ...HOST,
      readColumnDetails,
      approveColumnLabels: async () => {
        return ["Estado"];
      },
      isColumnShared: () => {
        return true;
      },
    },
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: (model, context, options) => {
      requests.push(
        context.messages.filter((message) => {
          return message.role === "toolResult";
        }),
      );
      return stream(model, context, options);
    },
    today: "2026-12-30",
    promptId: "data-agent-v8",
  });
  return { agent, requests };
}

function _expectError({
  result,
  text,
}: {
  result: ToolResultMessage | undefined;
  text: string;
}): void {
  expect(result?.isError).toBe(true);
  expect(result?.content).toEqual([{ type: "text", text }]);
  expect(result?.details).toBeUndefined();
}

describe("describe_columns validation in the model transcript", () => {
  it.each([
    ["t0", ["estado"], UNKNOWN_COLUMN],
    ["t0", ["Estado", "Status"], UNKNOWN_COLUMN],
    ["t9", ["Estado"], UNKNOWN_ALIAS],
  ] as const)(
    "guides recovery after %s and %j",
    async (table, columns, text) => {
      const readColumnDetails = vi.fn();
      const { agent, requests } = _createAgent({
        messages: [_describeCall({ table, columns: [...columns] })],
        readColumnDetails,
      });

      await agent.ask({ message: "What statuses are there?" });

      _expectError({ result: requests[1]?.[0], text });
      expect(readColumnDetails).not.toHaveBeenCalled();
    },
  );

  it("keeps the validation error alongside the corrected result", async () => {
    const { agent, requests } = _createAgent({
      messages: [
        _describeCall({ table: "t0", columns: ["estado"] }),
        _describeCall({
          table: "t0",
          columns: ["Estado"],
          id: "corrected-call",
        }),
      ],
      readColumnDetails: async () => {
        return {
          rowCount: 90,
          columns: [
            {
              name: "Estado",
              filledCount: 90,
              distinctCount: 2,
              isDistinctExact: true,
              labels: ["Cerrada", "Recibida"],
            },
          ],
        };
      },
    });

    await agent.ask({ message: "What statuses are there?" });

    const results = requests[2];
    expect(results).toHaveLength(2);
    _expectError({ result: results?.[0], text: UNKNOWN_COLUMN });
    expect(results?.[1]).toMatchObject({
      content: [
        {
          type: "text",
          text: 't0 has 90 rows.\n- Estado: 0% empty, 2 different values. Labels: "Cerrada", "Recibida".',
        },
      ],
      isError: false,
    });
  });

  it.each([
    "private sentinel Recibida",
    `${UNKNOWN_COLUMN} private sentinel Recibida`,
  ])("redacts a read failure %j", async (failure) => {
    const { agent, requests } = _createAgent({
      messages: [_describeCall({ table: "t0", columns: ["Estado"] })],
      readColumnDetails: async () => {
        throw new Error(failure);
      },
    });

    await agent.ask({ message: "What statuses are there?" });

    _expectError({ result: requests[1]?.[0], text: UNAVAILABLE });
  });

  it("redacts Pi's error when the request has too many columns", async () => {
    const readColumnDetails = vi.fn();
    const { agent, requests } = _createAgent({
      messages: [
        _describeCall({
          table: "t0",
          columns: Array<string>(13).fill("Estado"),
        }),
      ],
      readColumnDetails,
    });

    await agent.ask({ message: "What statuses are there?" });

    _expectError({ result: requests[1]?.[0], text: UNAVAILABLE });
    expect(readColumnDetails).not.toHaveBeenCalled();
  });
});
