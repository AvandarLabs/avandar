import { describe, expect, it } from "vitest";
import { hideWithdrawnLabels } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/hideWithdrawnLabels/hideWithdrawnLabels";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { DescribedColumns } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

const COLUMN = { filledCount: 90, distinctCount: 2, isDistinctExact: true };

const UNAVAILABLE_TEXT =
  "Column details are not available right now. Carry on without them: use lookup_values for a value the user named, or ask_user.";

const VALIDATION_TEXT =
  "Unknown column name. Use the exact column names listed under DATASETS.";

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

function _result(
  described: Readonly<DescribedColumns>,
): Extract<AgentMessage, { role: "toolResult" }> {
  return {
    role: "toolResult",
    toolCallId: described.toolCallId,
    toolName: "describe_columns",
    content: [
      { type: "text", text: makeColumnDescriptionText(described.description) },
    ],
    isError: false,
    timestamp: 1,
  };
}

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
  it.each([
    [[], VALIDATION_TEXT],
    [
      [{ type: "text" as const, text: "private sentinel Recibida" }],
      UNAVAILABLE_TEXT,
    ],
  ])(
    "allows validation text only as the whole result with %j appended",
    (extraContent, text) => {
      const message = {
        ..._result(DESCRIBED),
        isError: true,
        content: [
          { type: "text" as const, text: VALIDATION_TEXT },
          ...extraContent,
        ],
        details: { value: "private sentinel Recibida" },
      };

      const [result] = hideWithdrawnLabels({
        messages: [message],
        describedColumns: undefined,
        isColumnShared: undefined,
      });

      expect(result).toEqual({
        ...message,
        content: [{ type: "text", text }],
        details: undefined,
      });
    },
  );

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

  it.each(["call-1", ""])(
    "removes withdrawn labels when a facts-only call reused ID %j",
    (toolCallId) => {
      const approved = { ...DESCRIBED, toolCallId };
      const facts = {
        ...approved,
        description: {
          ...approved.description,
          asksForLabels: false,
          sharedLists: [],
        },
      };
      const messages = [_result(facts), _result(approved)];

      const hidden = hideWithdrawnLabels({
        messages,
        describedColumns: [facts, approved],
        isColumnShared: () => {
          return false;
        },
      });

      expect(hidden[0]).toBe(messages[0]);
      expect(hidden[1]).toMatchObject({
        content: [
          {
            type: "text",
            text: makeColumnDescriptionText({
              ...approved.description,
              sharedLists: [],
            }),
          },
        ],
      });
      expect(JSON.stringify(hidden)).not.toContain("Recibida");
    },
  );

  it("keeps unchanged descriptions with a reused ID by identity", () => {
    const other = {
      ...DESCRIBED,
      description: { ...DESCRIBED.description, alias: "t1" },
    };
    const messages = [_result(DESCRIBED), _result(other)];

    const hidden = hideWithdrawnLabels({
      messages,
      describedColumns: [DESCRIBED, other],
      isColumnShared: () => {
        return true;
      },
    });

    expect(hidden[0]).toBe(messages[0]);
    expect(hidden[1]).toBe(messages[1]);
  });

  it("leaves another tool unchanged when its ID collides", () => {
    const message = {
      ..._result(DESCRIBED),
      toolName: "run_query",
      content: [{ type: "text" as const, text: "The query has 2 columns." }],
      details: { rowCount: 90 },
    };

    const hidden = hideWithdrawnLabels({
      messages: [message],
      describedColumns: [DESCRIBED],
      isColumnShared: () => {
        return false;
      },
    });

    expect(hidden[0]).toBe(message);
  });

  it("keeps the literal read failure unchanged when its ID collides", () => {
    const message = {
      ..._result(DESCRIBED),
      content: [{ type: "text" as const, text: UNAVAILABLE_TEXT }],
    };

    const hidden = hideWithdrawnLabels({
      messages: [message],
      describedColumns: [DESCRIBED],
      isColumnShared: () => {
        return false;
      },
    });

    expect(hidden[0]).toBe(message);
  });

  it.each([false, true])(
    "replaces unrecorded content with safe text while keeping isError %j",
    (isError) => {
      const message = {
        ..._result(DESCRIBED),
        isError,
        details: { labels: ["Recibida"] },
      };

      const hidden = hideWithdrawnLabels({
        messages: [message],
        describedColumns: undefined,
        isColumnShared: () => {
          return true;
        },
      });

      expect(hidden[0]).toMatchObject({
        content: [{ type: "text", text: UNAVAILABLE_TEXT }],
        details: undefined,
        isError,
      });
      expect(JSON.stringify(hidden)).not.toContain("Recibida");
    },
  );

  it("withholds a description whose text matches but whose ID does not", () => {
    const hidden = hideWithdrawnLabels({
      messages: [_result(DESCRIBED)],
      describedColumns: [{ ...DESCRIBED, toolCallId: "another-call" }],
      isColumnShared: () => {
        return true;
      },
    });

    expect(hidden[0]).toMatchObject({
      content: [{ type: "text", text: UNAVAILABLE_TEXT }],
    });
  });

  it("withholds ambiguous matches even when the first dataset is shared", () => {
    const hidden = hideWithdrawnLabels({
      messages: [_result(DESCRIBED)],
      describedColumns: [
        { ...DESCRIBED, datasetId: "other-dataset" },
        DESCRIBED,
      ],
      isColumnShared: ({ datasetId }) => {
        return datasetId === "other-dataset";
      },
    });

    expect(hidden[0]).toMatchObject({
      content: [{ type: "text", text: UNAVAILABLE_TEXT }],
    });
  });

  it("requires the whole text to match a recorded description", () => {
    const hidden = hideWithdrawnLabels({
      messages: [
        {
          ..._result(DESCRIBED),
          content: [
            {
              type: "text",
              text: `${makeColumnDescriptionText(DESCRIBED.description)} More labels: Recibida.`,
            },
          ],
        },
      ],
      describedColumns: [DESCRIBED],
      isColumnShared: () => {
        return true;
      },
    });

    expect(hidden[0]).toMatchObject({
      content: [{ type: "text", text: UNAVAILABLE_TEXT }],
    });
  });

  it("withholds unverified content after a matching text block", () => {
    const message = _result(DESCRIBED);

    const hidden = hideWithdrawnLabels({
      messages: [
        {
          ...message,
          content: [
            ...message.content,
            { type: "text", text: "More labels: Recibida." },
          ],
        },
      ],
      describedColumns: [DESCRIBED],
      isColumnShared: () => {
        return true;
      },
    });

    expect(hidden[0]).toMatchObject({
      content: [{ type: "text", text: UNAVAILABLE_TEXT }],
    });
  });

  it("removes unverified details from an otherwise matched result", () => {
    const message = {
      ..._result(DESCRIBED),
      details: { labels: ["Untracked value"] },
    };

    const hidden = hideWithdrawnLabels({
      messages: [message],
      describedColumns: [DESCRIBED],
      isColumnShared: () => {
        return true;
      },
    });

    expect(hidden[0]).toMatchObject({
      content: message.content,
      details: undefined,
    });
    expect(JSON.stringify(hidden)).not.toContain("Untracked value");
  });

  it("removes unverified details from a literal read failure", () => {
    const hidden = hideWithdrawnLabels({
      messages: [
        {
          ..._result(DESCRIBED),
          content: [{ type: "text", text: UNAVAILABLE_TEXT }],
          details: { labels: ["Recibida"] },
        },
      ],
      describedColumns: [],
      isColumnShared: undefined,
    });

    expect(hidden[0]).toMatchObject({
      content: [{ type: "text", text: UNAVAILABLE_TEXT }],
      details: undefined,
    });
    expect(JSON.stringify(hidden)).not.toContain("Recibida");
  });
});
