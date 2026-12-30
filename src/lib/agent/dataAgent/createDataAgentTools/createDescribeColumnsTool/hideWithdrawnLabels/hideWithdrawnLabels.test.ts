import { describe, expect, it } from "vitest";
import { hideWithdrawnLabels } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/hideWithdrawnLabels/hideWithdrawnLabels";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { DescribedColumns } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

const COLUMN = { filledCount: 90, distinctCount: 2, isDistinctExact: true };

const DESCRIBED: DescribedColumns = {
  toolCallId: "call-1",
  datasetId: "requests",
  tableName: "requests",
  description: {
    alias: "t0",
    details: {
      rowCount: 90,
      columns: [
        { ...COLUMN, name: "Estado" },
        { ...COLUMN, name: "Tipo" },
      ],
    },
    asksForLabels: true,
    sharedLists: [
      { columnName: "Estado", labels: ["Cerrada", "Recibida"] },
      { columnName: "Tipo", labels: ["Consulta", "Queja"] },
    ],
    droppedColumnNames: [],
  },
};

const MESSAGES: AgentMessage[] = [
  { role: "user", content: "¿Quién tiene más pendientes?", timestamp: 0 },
  {
    role: "toolResult",
    toolCallId: "call-1",
    toolName: "describe_columns",
    content: [
      { type: "text", text: makeColumnDescriptionText(DESCRIBED.description) },
    ],
    isError: false,
    timestamp: 1,
  },
];

function _hide(sharedColumnNames: readonly string[]): AgentMessage[] {
  return hideWithdrawnLabels({
    messages: MESSAGES,
    describedColumns: [DESCRIBED],
    isColumnShared: ({ datasetId, columnName }) => {
      return datasetId === "requests" && sharedColumnNames.includes(columnName);
    },
  });
}

describe("hideWithdrawnLabels", () => {
  it("returns the same messages while every list is still shared", () => {
    const messages = _hide(["Estado", "Tipo"]);

    expect(messages[0]).toBe(MESSAGES[0]);
    expect(messages[1]).toBe(MESSAGES[1]);
  });

  it("takes a withdrawn list out and keeps the others", () => {
    const text = JSON.stringify(_hide(["Tipo"]));

    expect(text).not.toContain("Recibida");
    expect(text).toContain("Queja");
    expect(text).toContain(
      "Estado: 0% empty, 2 different values. Labels not available.",
    );
  });

  it("leaves the messages it was given unchanged", () => {
    const before = JSON.stringify(MESSAGES);

    _hide([]);

    expect(JSON.stringify(MESSAGES)).toBe(before);
  });
});
