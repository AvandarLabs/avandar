import { describe, expect, it, vi } from "vitest";
import {
  ALIASES,
  createHost,
  DATASET_ID,
  textOf,
} from "@/lib/agent/dataAgent/createDataAgentTools/__tests__/dataAgentTools.fixtures";
import { createDescribeColumnsTool } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/createDescribeColumnsTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { ColumnDetail } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type {
  ApproveColumnLabelsRequest,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

const DATASETS = [
  {
    id: DATASET_ID,
    name: "Requests",
    columns: ["Estado", "Tipo", "Responsable"].map((name) => {
      return { name, dataType: "varchar" };
    }),
  },
];

function _detail({
  name,
  labels,
}: {
  name: string;
  labels?: readonly string[];
}): ColumnDetail {
  return {
    name,
    filledCount: 90,
    distinctCount: labels?.length ?? 40,
    isDistinctExact: labels !== undefined,
    labels,
  };
}

const ESTADO = _detail({ name: "Estado", labels: ["Cerrada", "Recibida"] });
const TIPO = _detail({ name: "Tipo", labels: ["Consulta", "Queja"] });

/**
 * Labels whose list costs about 1,000 tokens, so that two do not fit one
 * request. Arabic letters count about one token each.
 */
function _longLabels(wordCount: number): string[] {
  return Array.from({ length: 25 }, (_item, index) => {
    return `${"طلب ".repeat(wordCount)}${index}`;
  });
}

function _createDescribingHost({
  columns,
  overrides = {},
}: {
  columns: readonly ColumnDetail[];
  overrides?: Partial<DataAgentHost>;
}): DataAgentHost {
  return createHost({
    readColumnDetails: vi.fn().mockResolvedValue({ rowCount: 90, columns }),
    approveColumnLabels: vi.fn(
      async ({ lists }: ApproveColumnLabelsRequest) => {
        return lists.map((list) => {
          return list.columnName;
        });
      },
    ),
    isColumnShared: () => {
      return true;
    },
    ...overrides,
  });
}

async function _describe(options: {
  host: DataAgentHost;
  params: { columns: string[]; labels: boolean; table?: string };
  state?: DataAgentRunState;
}): Promise<{ text: string; result: unknown }> {
  const tool = createDescribeColumnsTool({
    host: options.host,
    aliases: ALIASES,
    datasets: DATASETS,
    state: options.state ?? createDataAgentRunState(),
  });
  const result = await tool.execute("call-1", {
    table: "t0",
    ...options.params,
  });
  return { text: textOf(result), result };
}

describe("describe_columns", () => {
  it("sends facts without asking the user anything", async () => {
    const host = _createDescribingHost({
      columns: [_detail({ name: "Estado" })],
    });

    const { text } = await _describe({
      host,
      params: { columns: ["Estado"], labels: false },
    });

    expect(text).toBe(
      "t0 has 90 rows.\n- Estado: 0% empty, about 40 different values.",
    );
    expect(host.readColumnDetails).toHaveBeenCalledWith({
      tableName: DATASET_ID,
      columns: [{ name: "Estado", dataType: "varchar" }],
      includesLabels: false,
    });
    expect(host.approveColumnLabels).not.toHaveBeenCalled();
  });

  it("sends an approved list and records it", async () => {
    const state = createDataAgentRunState();

    const { text } = await _describe({
      host: _createDescribingHost({ columns: [ESTADO] }),
      params: { columns: ["Estado"], labels: true },
      state,
    });

    expect(text).toContain(`Labels: "Cerrada", "Recibida".`);
    expect(state.valuesSentToModel).toEqual(["Cerrada", "Recibida"]);
    expect(state.describedColumns).toMatchObject([
      {
        toolCallId: "call-1",
        datasetId: DATASET_ID,
        description: {
          sharedLists: [
            { columnName: "Estado", labels: ["Cerrada", "Recibida"] },
          ],
        },
      },
    ]);
  });

  it("asks about the dataset by name, and only about lists that passed", async () => {
    const host = _createDescribingHost({
      columns: [
        ESTADO,
        _detail({
          name: "Responsable",
          labels: ["Rosa Quispe", "Juan Mamani"],
        }),
      ],
    });

    await _describe({
      host,
      params: { columns: ["Estado", "Responsable"], labels: true },
    });

    expect(host.approveColumnLabels).toHaveBeenCalledWith({
      datasetId: DATASET_ID,
      datasetName: "Requests",
      lists: [{ columnName: "Estado", labels: ["Cerrada", "Recibida"] }],
    });
  });

  it("does not ask when no list passed the safety check", async () => {
    const host = _createDescribingHost({
      columns: [
        _detail({
          name: "Responsable",
          labels: ["Rosa Quispe", "Juan Mamani"],
        }),
      ],
    });

    const { text } = await _describe({
      host,
      params: { columns: ["Responsable"], labels: true },
    });

    expect(host.approveColumnLabels).not.toHaveBeenCalled();
    expect(text).toContain("Labels not available.");
    expect(text).not.toContain("Quispe");
  });

  it("reads the same for a refused list and a withheld one", async () => {
    const refused = await _describe({
      host: _createDescribingHost({
        columns: [ESTADO],
        overrides: {
          approveColumnLabels: vi.fn().mockResolvedValue([]),
        },
      }),
      params: { columns: ["Estado"], labels: true },
    });
    const withheld = await _describe({
      host: _createDescribingHost({
        columns: [
          _detail({ name: "Estado", labels: ["Rosa Quispe", "Juan Mamani"] }),
        ],
      }),
      params: { columns: ["Estado"], labels: true },
    });

    expect(refused.text).toBe(withheld.text);
  });

  it("asks only about the lists that fit one request", async () => {
    const host = _createDescribingHost({
      columns: [
        _detail({ name: "Estado", labels: _longLabels(12) }),
        _detail({ name: "Tipo", labels: _longLabels(11) }),
      ],
    });

    const { text } = await _describe({
      host,
      params: { columns: ["Estado", "Tipo"], labels: true },
    });

    expect(host.approveColumnLabels).toHaveBeenCalledWith(
      expect.objectContaining({
        lists: [{ columnName: "Tipo", labels: _longLabels(11) }],
      }),
    );
    expect(text).toMatch(/- Estado: .* Ask for this column on its own\.\n/);
  });

  it("keeps labels out of the result's details", async () => {
    const { result } = await _describe({
      host: _createDescribingHost({ columns: [ESTADO] }),
      params: { columns: ["Estado"], labels: true },
    });

    expect(result).toMatchObject({ details: undefined });
  });

  it("keeps raw labels it did not send out of the run state", async () => {
    const state = createDataAgentRunState();

    await _describe({
      host: _createDescribingHost({
        columns: [
          _detail({
            name: "Responsable",
            labels: ["Rosa Quispe", "Juan Mamani"],
          }),
        ],
      }),
      params: { columns: ["Responsable"], labels: true },
      state,
    });

    expect(JSON.stringify(state)).not.toContain("Quispe");
  });

  it("tells the model to carry on when the columns cannot be read", async () => {
    const state = createDataAgentRunState();

    const { text } = await _describe({
      host: _createDescribingHost({
        columns: [],
        overrides: {
          readColumnDetails: vi
            .fn()
            .mockResolvedValue({ error: `Dataset "Requests" is offline` }),
        },
      }),
      params: { columns: ["Estado"], labels: true },
      state,
    });

    expect(text).toContain("Carry on without them");
    expect(text).not.toContain("offline");
    expect(state.describedColumns).toBeUndefined();
  });

  it.each([
    [{ table: "t9", columns: ["Estado"] }, `Unknown table alias "t9"`],
    [{ columns: ["Status"] }, `t0 has no column named "Status"`],
  ])("rejects names it does not know: %j", async (params, message) => {
    await expect(
      _describe({
        host: _createDescribingHost({ columns: [ESTADO] }),
        params: { ...params, labels: true },
      }),
    ).rejects.toThrow(message);
  });

  it("describes a column once when it is named twice", async () => {
    const host = _createDescribingHost({ columns: [TIPO] });

    await _describe({
      host,
      params: { columns: ["Tipo", "Tipo"], labels: false },
    });

    expect(host.readColumnDetails).toHaveBeenCalledWith(
      expect.objectContaining({
        columns: [{ name: "Tipo", dataType: "varchar" }],
      }),
    );
  });
});
