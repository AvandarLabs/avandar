/** Shared request boundaries for the chart settings integration tests. */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { EditorView } from "@codemirror/view";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import type { ReactElement } from "react";

/** Lets chart settings tests supply workspace SQL results. */
const run = vi.hoisted(() => {
  return vi.fn();
});
/** Lets chart settings tests supply generated SQL responses. */
const generate = vi.hoisted(() => {
  return vi.fn();
});
export { run, generate };

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { get: generate } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getAll: async () => {
        return [{ id: "a" }];
      },
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: run } };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [];
    },
  };
});
vi.mock("@/components/sql/sql-helpers/useSqlDisplayCatalog", () => {
  return {
    useSqlDisplayCatalog: () => {
      return { catalog: { datasets: [] } };
    },
  };
});

/** Renders settings with their query providers and real controls. */
export function drawChartSettings(
  element: ReactElement,
): ReturnType<typeof render> {
  const client = new QueryClient();
  return render(element, {
    wrapper: ({ children }) => {
      return (
        <QueryClientProvider client={client}>
          <AvaQueryProvider onError={vi.fn()}>{children}</AvaQueryProvider>
        </QueryClientProvider>
      );
    },
  });
}

/** Edits the real SQL editor and confirms the current draft with Run. */
export async function runChartSql(query: string): Promise<void> {
  const advanced = screen.getByRole("button", { name: "Advanced" });
  if (advanced.getAttribute("aria-expanded") !== "true") {
    fireEvent.click(advanced);
  }
  const content = await screen.findByRole("textbox", { name: "SQL" });
  const editor = EditorView.findFromDOM(content);
  if (!editor) {
    throw new Error("The SQL editor was not mounted");
  }
  act(() => {
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: query },
    });
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
  });
}
