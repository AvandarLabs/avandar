/** Tests Map-first beforeToolCall batch stops and run resets. */
import { describe, expect, it, vi } from "vitest";
import {
  HOST,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import {
  batchMessage,
  makeAgentWithScript,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgentBatch.fixtures";

const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const VALID_LOOKUP_ARGS = {
  table: "t0",
  column: "state",
  values: [{ named: "CA", forms: ["California", "CA"] }],
  question: "Which state do you mean?",
};
const VALID_RUN_QUERY_ARGS = {
  sql: 'SELECT COUNT(*) AS total FROM "t0"',
  summary: "Total rows.",
};

describe("dataAgent Map-first beforeToolCall batch stops", () => {
  it("blocks trailing run_query and lookup_values when Map-first returns stale", async () => {
    const showQuery = vi.fn();
    const readColumnValues = vi.fn().mockResolvedValue(["California"]);
    const approveValuesForModel = vi.fn().mockResolvedValue(true);
    const checkQuery = vi.fn();
    const addDashboardBlock = vi.fn().mockResolvedValueOnce({ kind: "stale" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "Budget",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-query",
              name: "run_query",
              arguments: VALID_RUN_QUERY_ARGS,
            },
            {
              id: "c-lookup",
              name: "lookup_values",
              arguments: VALID_LOOKUP_ARGS,
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        showQuery,
        readColumnValues,
        approveValuesForModel,
        checkQuery,
        addDashboardBlock,
      },
    });

    const staleReply = await dataAgent.ask({
      message: "Add Origins to Budget",
    });
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(showQuery).not.toHaveBeenCalled();
    expect(readColumnValues).not.toHaveBeenCalled();
    expect(approveValuesForModel).not.toHaveBeenCalled();
    expect(staleReply.text).toBe("");
    expect(staleReply.failure).toBeUndefined();
  });

  it("places a Map on the next ask after a stale Map batch", async () => {
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "stale" })
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "Budget",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-query",
              name: "run_query",
              arguments: VALID_RUN_QUERY_ARGS,
            },
            {
              id: "c-lookup",
              name: "lookup_values",
              arguments: VALID_LOOKUP_ARGS,
            },
          ],
        }),
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        showQuery: vi.fn(),
        readColumnValues: vi.fn().mockResolvedValue(["California"]),
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    await dataAgent.ask({ message: "Add Origins to Budget" });
    const nextReply = await dataAgent.ask({ message: "Add Origins again" });
    expect(streamCalls).toHaveBeenCalledTimes(2);
    expect(nextReply.failure).toBeUndefined();
    expect(nextReply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("blocks trailing HeadingBlock and DataViz after a Map network_error", async () => {
    const approveValuesForModel = vi.fn().mockResolvedValue(true);
    const checkQuery = vi.fn();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "network_error" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-heading",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "HeadingBlock", text: "Summary" },
                summary: "Added heading.",
              },
            },
            {
              id: "c-chart",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: {
                  kind: "DataViz",
                  prompt: "Cases",
                  sql: 'SELECT COUNT(*) FROM "t0"',
                  vizType: "bar",
                },
                summary: "Added chart.",
              },
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        approveValuesForModel,
        checkQuery,
        addDashboardBlock,
      },
    });

    const failedReply = await dataAgent.ask({ message: "Add Origins" });
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(checkQuery).not.toHaveBeenCalled();
    expect(approveValuesForModel).not.toHaveBeenCalled();
    expect(failedReply.text).toBe("");
    expect(failedReply.failure).toBe("map_network_error");
    expect(failedReply.state.dashboardBlock).toBeUndefined();
  });

  it("places a Map on the next ask after a Map network_error", async () => {
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "network_error" })
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-heading",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "HeadingBlock", text: "Summary" },
                summary: "Added heading.",
              },
            },
            {
              id: "c-chart",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: {
                  kind: "DataViz",
                  prompt: "Cases",
                  sql: 'SELECT COUNT(*) FROM "t0"',
                  vizType: "bar",
                },
                summary: "Added chart.",
              },
            },
          ],
        }),
        toolCallMessage("add_dashboard_block", {
          dashboard: "current",
          block: { kind: "Map", mapId: MAP_ID },
          summary: "Added map.",
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    await dataAgent.ask({ message: "Add Origins" });
    const retriedReply = await dataAgent.ask({ message: "Retry Origins" });
    expect(streamCalls).toHaveBeenCalledTimes(2);
    expect(retriedReply.failure).toBeUndefined();
    expect(retriedReply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("keeps the first Map outcome when a trailing run_query is blocked", async () => {
    const showQuery = vi.fn();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValueOnce({ kind: "added_to_editor" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-query",
              name: "run_query",
              arguments: VALID_RUN_QUERY_ARGS,
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        showQuery,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    const reply = await dataAgent.ask({ message: "Add Origins" });
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(showQuery).not.toHaveBeenCalled();
    expect(reply.failure).toBeUndefined();
    expect(reply.text).toBe("");
    expect(reply.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("ends a schema-valid lookup-then-stale-Map batch without another model call", async () => {
    const readColumnValues = vi.fn().mockResolvedValue(["California"]);
    const addDashboardBlock = vi.fn().mockResolvedValueOnce({ kind: "stale" });

    const { dataAgent, streamCalls } = makeAgentWithScript({
      messages: [
        batchMessage({
          text: "Added!",
          calls: [
            {
              id: "c-lookup",
              name: "lookup_values",
              arguments: VALID_LOOKUP_ARGS,
            },
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
          ],
        }),
        textMessage("Should not be called"),
      ],
      host: {
        ...HOST,
        readColumnValues,
        approveValuesForModel: vi.fn().mockResolvedValue(true),
        checkQuery: vi.fn(),
        addDashboardBlock,
      },
    });

    const reply = await dataAgent.ask({ message: "Add Origins" });
    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(readColumnValues).toHaveBeenCalledTimes(1);
    expect(reply.text).toBe("");
    expect(reply.failure).toBeUndefined();
  });
});
