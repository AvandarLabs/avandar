/**
 * Exercises chart authoring with the workspace data and language service
 * replaced at their boundaries.
 */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { GadgetPageContext } from "../../../GadgetPageContext";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { ReactElement, ReactNode } from "react";

/** Boundary spies for the gadget setup and settings tests. */
const gadgetSetupMock = vi.hoisted(() => {
  return {
    workspaceId: "workspace",
    generate: vi.fn(),
    run: vi.fn(),
    notice: vi.fn(),
    log: vi.fn(),
  };
});
export { gadgetSetupMock };
const datasets = [
  { id: "b", name: "Beds", columns: [{ name: "beds", dataType: "bigint" }] },
  {
    id: "a",
    name: "California COVID cases",
    columns: [
      { name: "date", dataType: "date" },
      { name: "cases", dataType: "bigint" },
      { name: "county", dataType: "varchar" },
    ],
  },
];
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAllDatasetsWithColumns: () => {
        return [datasets];
      },
      getAll: async () => {
        return datasets;
      },
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: gadgetSetupMock.workspaceId };
    },
  };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { get: gadgetSetupMock.generate } };
});
vi.mock("@/utils/Logger", () => {
  return {
    Logger: { error: gadgetSetupMock.log, log: vi.fn() },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return {
    WorkspaceQuerySession: { runQuery: gadgetSetupMock.run },
  };
});
vi.mock("@/components/sql/sql-helpers/useSqlDisplayCatalog", () => {
  return {
    useSqlDisplayCatalog: () => {
      return { catalog: { datasets: [] } };
    },
  };
});
vi.mock("@/components/sql/SqlEditor/SqlEditor", () => {
  return {
    SqlEditor: ({
      value,
      onChange,
    }: {
      value: string;
      onChange: (sql: string) => void;
    }) => {
      return (
        <textarea
          aria-label="SQL"
          value={value}
          onChange={(event) => {
            return onChange(event.currentTarget.value);
          }}
        />
      );
    },
  };
});
vi.mock(
  "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/VizSettingsFormBody",
  () => {
    return {
      VizSettingsFormBody: () => {
        return null;
      },
    };
  },
);
/** Starts chart settings with a dataset and grouped query. */
export const initialChartSettings: Settings = {
  query: {
    sql: "SELECT 1",
    form: {
      datasetId: "a",
      show: { type: "rows" },
      by: { columnName: "county" },
      order: "largest",
    },
  },
  columns: {
    keyedBy: "columnId",
    vizConfig: { vizType: "table" },
    registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] },
  },
  topGroups: 12,
};

/** Renders a gadget using fixtures for workspace data and requests. */
export function drawGadgetSetup({
  element,
  pageData = [],
}: {
  element: ReactElement;
  pageData?: string[];
}): ReturnType<typeof render> {
  const client = new QueryClient();
  return render(element, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={client}>
          <AvaQueryProvider onError={gadgetSetupMock.notice}>
            <GadgetPageContext.Provider
              value={{
                getDatasetIds: () => {
                  return pageData;
                },
              }}
            >
              {children}
            </GadgetPageContext.Provider>
          </AvaQueryProvider>
        </QueryClientProvider>
      );
    },
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  gadgetSetupMock.run.mockReset();
  gadgetSetupMock.workspaceId = "workspace";
});

/** Starts and observes the mocked request for either authoring method. */
export async function startPendingQuery(
  mode: "Advanced" | "Ask in your own words",
): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: mode }));
  if (mode === "Advanced") {
    fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
      target: { value: "SELECT 2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      return expect(gadgetSetupMock.run).toHaveBeenCalled();
    });
  } else {
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
      target: { value: "How many?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => {
      return expect(gadgetSetupMock.generate).toHaveBeenCalled();
    });
  }
}
