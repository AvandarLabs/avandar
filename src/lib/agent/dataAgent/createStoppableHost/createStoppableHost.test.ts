import { describe, expect, it, vi } from "vitest";
import { createStoppableHost } from "./createStoppableHost";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

const QUERY = { sql: "SELECT 1", summary: "One." };
const VALUES = { values: ["Ohio"], reason: "query_filter" } as const;

function _waitForever(): Promise<never> {
  return new Promise(() => {});
}

function _createHost(overrides: Partial<DataAgentHost> = {}): DataAgentHost {
  return {
    showQuery: vi.fn(_waitForever),
    readColumnValues: vi.fn(_waitForever),
    askUser: vi.fn(_waitForever),
    approveValuesForModel: vi.fn(_waitForever),
    checkQuery: vi.fn(_waitForever),
    addDashboardBlock: vi.fn(_waitForever),
    readColumnDetails: vi.fn(_waitForever),
    approveColumnLabels: vi.fn(_waitForever),
    ...overrides,
  };
}

describe("createStoppableHost", () => {
  it("gives the query and the consent step the run's signal", async () => {
    const host = _createHost({
      showQuery: vi.fn().mockResolvedValue({ kind: "failed", error: "x" }),
      approveValuesForModel: vi.fn().mockResolvedValue(true),
    });
    const { signal } = new AbortController();
    const stoppableHost = createStoppableHost({ host, signal });

    await stoppableHost.approveValuesForModel(VALUES);
    await stoppableHost.showQuery(QUERY);

    expect(host.approveValuesForModel).toHaveBeenCalledWith({
      ...VALUES,
      signal,
    });
    expect(host.showQuery).toHaveBeenCalledWith({ ...QUERY, signal });
  });

  it("passes the tool's signal to lookup and chart-check queries", async () => {
    const host = _createHost({
      readColumnValues: vi.fn().mockResolvedValue([]),
      checkQuery: vi
        .fn()
        .mockResolvedValue({ kind: "empty", columns: [], rowCount: 0 }),
    });
    const { signal } = new AbortController();
    const stoppableHost = createStoppableHost({ host, signal });

    await stoppableHost.readColumnValues("SELECT 1");
    await stoppableHost.checkQuery!("SELECT 2");

    expect(host.readColumnValues).toHaveBeenCalledWith("SELECT 1", signal);
    expect(host.checkQuery).toHaveBeenCalledWith("SELECT 2", signal);
  });

  it.each([
    [
      "showQuery",
      (host: DataAgentHost) => {
        return host.showQuery(QUERY);
      },
    ],
    [
      "approveValuesForModel",
      (host: DataAgentHost) => {
        return host.approveValuesForModel(VALUES);
      },
    ],
    [
      "readColumnValues",
      (host: DataAgentHost) => {
        return host.readColumnValues("SELECT 1");
      },
    ],
    [
      "checkQuery",
      (host: DataAgentHost) => {
        return host.checkQuery!("SELECT 1");
      },
    ],
    [
      "askUser",
      (host: DataAgentHost) => {
        return host.askUser({
          question: "Which?",
          options: ["A", "B"],
          isMulti: false,
          kind: "choice",
        });
      },
    ],
    [
      "addDashboardBlock",
      (host: DataAgentHost) => {
        return host.addDashboardBlock!({
          dashboard: "current",
          block: { kind: "HeadingBlock", text: "Deaths" },
        });
      },
    ],
    [
      "readColumnDetails",
      (host: DataAgentHost) => {
        return host.readColumnDetails!({
          tableName: "requests",
          columns: [{ name: "Estado", dataType: "varchar" }],
          includesLabels: true,
        });
      },
    ],
    [
      "approveColumnLabels",
      (host: DataAgentHost) => {
        return host.approveColumnLabels!({
          datasetId: "requests",
          datasetName: "Requests",
          lists: [{ columnName: "Estado", labels: ["Recibida"] }],
        });
      },
    ],
  ] as const)(
    "rejects a pending %s at once when the run stops",
    async (_name, callHost) => {
      const controller = new AbortController();
      const pending = callHost(
        createStoppableHost({ host: _createHost(), signal: controller.signal }),
      );

      controller.abort();

      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    },
  );

  it("starts nothing once the run has stopped", async () => {
    const host = _createHost();
    const stoppableHost = createStoppableHost({
      host,
      signal: AbortSignal.abort(),
    });

    await expect(stoppableHost.showQuery(QUERY)).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(host.showQuery).not.toHaveBeenCalled();
  });

  it("leaves out the chart check a host does not have", () => {
    const stoppableHost = createStoppableHost({
      host: _createHost({ checkQuery: undefined }),
      signal: new AbortController().signal,
    });

    expect(stoppableHost.checkQuery).toBeUndefined();
  });

  it("leaves out the column methods a host does not have", () => {
    const stoppableHost = createStoppableHost({
      host: _createHost({
        readColumnDetails: undefined,
        approveColumnLabels: undefined,
      }),
      signal: new AbortController().signal,
    });

    expect(stoppableHost.readColumnDetails).toBeUndefined();
    expect(stoppableHost.approveColumnLabels).toBeUndefined();
  });
});
