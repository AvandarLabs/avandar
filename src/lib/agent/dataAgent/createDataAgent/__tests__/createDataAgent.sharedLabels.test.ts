import { prop } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import {
  HOST,
  MODEL,
  createAssistantMessage,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import {
  createDataAgent,
  createDataAgentToolList,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type {
  CreateDataAgentOptions,
  DataAgent,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AssistantMessage } from "@earendil-works/pi-ai";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

const DATASETS = [
  {
    id: DATASET_ID,
    name: "Requests",
    columns: [
      { name: "Estado", dataType: "varchar" },
      { name: "Responsable", dataType: "varchar" },
    ],
  },
];

const DESCRIBE_CALL = toolCallMessage("describe_columns", {
  table: "t0",
  columns: ["Estado"],
  labels: true,
});

const PENDING_SQL = `SELECT "Responsable", count(*) AS n FROM "t0" WHERE "Estado" IN ('En revisión', 'Recibida') GROUP BY 1`;

const UNREADABLE_SQL = `SELECT CASE WHEN "Estado" IN ('En revisión', 'Recibida') THEN 'Pendiente' ELSE 'Otra' END AS g, count(*) FROM "t0" GROUP BY 1`;

function _createSharingHost(
  overrides: Partial<DataAgentHost> = {},
): DataAgentHost {
  return {
    ...HOST,
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    showQuery: vi.fn().mockResolvedValue({
      kind: "rows",
      columns: [{ name: "n", type: "BIGINT" }],
      rowCount: 3,
    }),
    readColumnDetails: vi.fn().mockResolvedValue({
      rowCount: 90,
      columns: [
        {
          name: "Estado",
          filledCount: 90,
          distinctCount: 3,
          isDistinctExact: true,
          labels: ["Cerrada", "En revisión", "Recibida"],
        },
      ],
    }),
    approveColumnLabels: vi.fn().mockResolvedValue(["Estado"]),
    isColumnShared: () => {
      return true;
    },
    ...overrides,
  };
}

/** An agent whose model says `messages`, and what each request sent it. */
function _createAgent(options: {
  host: DataAgentHost;
  messages: readonly AssistantMessage[];
}): { dataAgent: DataAgent; requests: string[] } {
  const requests: string[] = [];
  const stream = scriptedStream(options.messages);
  const dataAgent = createDataAgent({
    datasets: DATASETS,
    host: options.host,
    policy: { primary: { model: MODEL, thinkingLevel: "off" } },
    streamFn: (model, context, streamOptions) => {
      const conversation = context.messages.filter((message) => {
        return message.role !== "system";
      });
      requests.push(JSON.stringify(conversation));
      return stream(model, context, streamOptions);
    },
    today: "2026-12-30",
    promptId: "data-agent-v8",
  });
  return { dataAgent, requests };
}

function _queryMessage({
  sql,
  summary,
}: {
  sql: string;
  summary: string;
}): AssistantMessage {
  return toolCallMessage("run_query", { sql, summary });
}

describe("describe_columns in the agent", () => {
  it.each([
    ["the prompt version serves it", {}, true],
    ["an older version does not", { promptId: "data-agent-v7" }, false],
    ["the model writes query plans", { queryTools: "plan" }, false],
    ["the host cannot describe columns", { host: HOST }, false],
  ] as const)("is offered only when %s", (_case, overrides, isOffered) => {
    const options: CreateDataAgentOptions = {
      datasets: DATASETS,
      host: _createSharingHost(),
      policy: { primary: { model: MODEL, thinkingLevel: "off" } },
      streamFn: vi.fn(),
      today: "2026-12-30",
      promptId: "data-agent-v8",
      ...overrides,
    };

    const names = createDataAgentToolList(
      options,
      [],
      createDataAgentRunState(),
    ).map(prop("name"));

    expect(names.includes("describe_columns")).toBe(isOffered);
  });

  it("names the labels a summary leaves out", async () => {
    const { dataAgent } = _createAgent({
      host: _createSharingHost(),
      messages: [
        DESCRIBE_CALL,
        _queryMessage({
          sql: PENDING_SQL,
          summary: "Quién tiene más solicitudes pendientes.",
        }),
      ],
    });

    const reply = await dataAgent.ask({ message: "¿Quién tiene más?" });

    expect(reply.text).toBe(
      "Quién tiene más solicitudes pendientes.\n\nEstado: En revisión, Recibida",
    );
  });

  it("adds nothing when the summary names every counted label", async () => {
    const summary = "Conté como pendientes: En revisión, Recibida.";
    const { dataAgent } = _createAgent({
      host: _createSharingHost(),
      messages: [DESCRIBE_CALL, _queryMessage({ sql: PENDING_SQL, summary })],
    });

    const reply = await dataAgent.ask({ message: "¿Quién tiene más?" });

    expect(reply.text).toBe(summary);
  });

  it.each([
    ["Pendientes.", "Pendientes.\n\nEstado: En revisión, Recibida"],
    ["En revisión y Recibida.", "En revisión y Recibida."],
  ])(
    "names counted labels in mixed-batch prose: %s",
    async (prose, expected) => {
      const batch = createAssistantMessage(
        [
          {
            type: "toolCall",
            id: "query-id",
            name: "run_query",
            arguments: { sql: PENDING_SQL, summary: "Resumen." },
          },
          {
            type: "toolCall",
            id: "metadata-id",
            name: "describe_columns",
            arguments: { table: "t0", columns: ["Estado"], labels: false },
          },
        ],
        "toolUse",
      );
      const { dataAgent, requests } = _createAgent({
        host: _createSharingHost(),
        messages: [DESCRIBE_CALL, batch, textMessage(prose)],
      });

      const reply = await dataAgent.ask({ message: "¿Quién tiene más?" });

      expect(requests).toHaveLength(3);
      expect(reply.text).toBe(expected);
    },
  );

  it("still names the labels in a later question", async () => {
    const { dataAgent } = _createAgent({
      host: _createSharingHost(),
      messages: [
        DESCRIBE_CALL,
        _queryMessage({ sql: PENDING_SQL, summary: "Por responsable." }),
        _queryMessage({ sql: PENDING_SQL, summary: "Otra vez." }),
      ],
    });

    await dataAgent.ask({ message: "¿Quién tiene más?" });
    const reply = await dataAgent.ask({ message: "Otra vez" });

    expect(reply.text).toBe("Otra vez.\n\nEstado: En revisión, Recibida");
  });

  it("names the labels when nothing matched them", async () => {
    const { dataAgent } = _createAgent({
      host: _createSharingHost({
        showQuery: vi
          .fn()
          .mockResolvedValue({ kind: "empty", columns: [], rowCount: 0 }),
      }),
      messages: [
        DESCRIBE_CALL,
        _queryMessage({ sql: PENDING_SQL, summary: "Pendientes." }),
        textMessage("Nadie tiene pendientes."),
      ],
    });

    const reply = await dataAgent.ask({ message: "¿Quién tiene más?" });

    expect(reply.text).toBe(
      "Nadie tiene pendientes.\n\nEstado: En revisión, Recibida",
    );
  });

  it("does not ask for consent again for shared labels", async () => {
    const host = _createSharingHost();
    const { dataAgent } = _createAgent({
      host,
      messages: [
        DESCRIBE_CALL,
        _queryMessage({ sql: PENDING_SQL, summary: "Pendientes." }),
      ],
    });

    await dataAgent.ask({ message: "¿Quién tiene más?" });

    expect(host.approveValuesForModel).toHaveBeenCalledWith(
      expect.objectContaining({ values: [] }),
    );
  });

  it("asks once for a filter it can read, without using up a query", async () => {
    const host = _createSharingHost();
    const { dataAgent, requests } = _createAgent({
      host,
      messages: [
        DESCRIBE_CALL,
        _queryMessage({ sql: UNREADABLE_SQL, summary: "Pendientes y otras." }),
        _queryMessage({ sql: PENDING_SQL, summary: "Pendientes." }),
      ],
    });

    const reply = await dataAgent.ask({ message: "¿Cuántas hay?" });

    expect(requests[2]).toContain("plain IN list");
    expect(host.showQuery).toHaveBeenCalledTimes(1);
    expect(reply.state.queryRuns).toBe(1);
    expect(reply.state.unreadLabelUse).toEqual([]);
  });

  it("runs a second unreadable query and keeps the labels it writes", async () => {
    const { dataAgent } = _createAgent({
      host: _createSharingHost(),
      messages: [
        DESCRIBE_CALL,
        _queryMessage({ sql: UNREADABLE_SQL, summary: "Pendientes y otras." }),
        _queryMessage({ sql: UNREADABLE_SQL, summary: "Pendientes y otras." }),
        _queryMessage({ sql: PENDING_SQL, summary: "Pendientes." }),
      ],
    });

    const first = await dataAgent.ask({ message: "¿Cuántas hay?" });
    const firstUse = first.state.unreadLabelUse;
    const second = await dataAgent.ask({ message: "¿Y pendientes?" });

    expect(firstUse).toEqual([
      { columnName: "Estado", labels: ["En revisión", "Recibida"] },
    ]);
    expect(second.state.unreadLabelUse).toEqual([]);
  });

  it("names the labels a dashboard chart counts", async () => {
    const { dataAgent } = _createAgent({
      host: _createSharingHost({
        checkQuery: vi
          .fn()
          .mockResolvedValue({ kind: "rows", columns: [], rowCount: 3 }),
        addDashboardBlock: vi
          .fn()
          .mockResolvedValue({ kind: "added_to_editor" }),
      }),
      messages: [
        DESCRIBE_CALL,
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: {
            kind: "DataViz",
            prompt: "Pendientes",
            sql: PENDING_SQL,
            vizType: "bar",
          },
          summary: "Agregué un gráfico de pendientes.",
        }),
      ],
    });

    const reply = await dataAgent.ask({ message: "Agrégalo al tablero" });

    expect(reply.text).toBe(
      "Agregué un gráfico de pendientes.\n\nEstado: En revisión, Recibida",
    );
  });

  it("sends no withdrawn list in the next request", async () => {
    let isShared = true;
    const { dataAgent, requests } = _createAgent({
      host: _createSharingHost({
        isColumnShared: () => {
          return isShared;
        },
      }),
      messages: [
        DESCRIBE_CALL,
        textMessage("Puedo contar los pendientes."),
        textMessage("De nada."),
      ],
    });

    await dataAgent.ask({ message: "¿Qué estados hay?" });
    isShared = false;
    await dataAgent.ask({ message: "Gracias" });

    expect(requests[1]).toContain("Recibida");
    expect(requests[2]).not.toContain("Recibida");
    expect(requests[2]).toContain("Labels not available.");
  });
});
