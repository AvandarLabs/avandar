import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { render } from "@/test-utils";
import { DataVizPBlock } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import { DataPageFilterStateManager } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { PuckContext } from "@puckeditor/core";

const TEST_DATA_PAGE_ID = "00000000-0000-4000-8000-000000000001";

const TEST_WORKSPACE_ID = "00000000-0000-4000-8000-000000000002";

function fakePuckContext(): PuckContext {
  return {
    renderDropZone: () => {
      return null;
    },
    metadata: {
      auth: "workspace",
      workspaceId: TEST_WORKSPACE_ID,
      dataPageId: TEST_DATA_PAGE_ID,
    },
    isEditing: true,
    dragRef: null,
  };
}

function renderBlock(props: {
  prompt: string;
  rawSql: string;
  vizType: string;
  vizConfig: UiVizConfig;
}): ReturnType<typeof render> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AvandarAppProvider>
        <DataPageFilterStateManager.Provider>
          <DataVizPBlock
            id="chart"
            columnBindingVersion={0}
            puck={fakePuckContext()}
            nlQuery={{
              prompt: props.prompt,
              rawSql: props.rawSql,
              generations: [],
            }}
            vizType={
              props.vizType as Parameters<typeof DataVizPBlock>[0]["vizType"]
            }
            vizConfig={props.vizConfig}
            globalFilterSubscription={{ mode: "all", subscribedFilterIds: [] }}
            localFilters={[]}
          />
        </DataPageFilterStateManager.Provider>
      </AvandarAppProvider>
    </QueryClientProvider>,
  );
}

/**
 * Renders a version 0 `DataVizPBlock` inside the providers it needs, with a
 * fake Puck context and fixed workspace and data page IDs. Used only by the
 * `DataVizPBlock` tests.
 */
export const DataVizPBlockTestFixtures = {
  /** Test data page ID used by the data viz p block test assertions. */
  TEST_DATA_PAGE_ID,
  /** Test workspace ID used by the data viz p block test assertions. */
  TEST_WORKSPACE_ID,
  /** Fake puck context used by the data viz p block test assertions. */
  fakePuckContext,
  /** Renders block. */
  renderBlock,
};
