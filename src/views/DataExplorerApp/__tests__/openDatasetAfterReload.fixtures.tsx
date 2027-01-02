import { Menu } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  act,
  fireEvent,
  renderHook,
  screen,
  TestProviders,
  waitFor,
} from "@/test-utils";
import { DataExplorerOpenDatasetMenuItems } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerOpenDatasetMenuItems/DataExplorerOpenDatasetMenuItems";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { DataExplorerSearchSchema } from "@/views/DataExplorerApp/DataExplorerUrlState";
import { useDataExplorerUrlSync } from "@/views/DataExplorerApp/useDataExplorerUrlSync";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

/** The dataset that the person opens. */
export const DATASET = createPartialDoubleForTest<Dataset.T>({
  id: "dataset-1" as Dataset.Id,
  name: "Cases by week",
});

const VIRTUAL_DATASET = createPartialDoubleForTest<VirtualDataset.T>({
  id: "virtual-1" as VirtualDataset.Id,
  datasetId: DATASET.id,
  rawSql: "SELECT seen",
  updatedAt: "2027-01-01T00:00:00.123456+00:00",
});

/** Stores the query of `DATASET`, and keeps replaced ones as a server does. */
export function createFakeQueryServer(): {
  getStored: () => VirtualDataset.T;
  getKeptQueries: () => readonly string[];
  save: (options: { from: VirtualDataset.T; rawSql: string }) => void;
  saveAsColleague: () => void;
} {
  let stored = VIRTUAL_DATASET;
  let saveCount = 0;
  const keptQueries: string[] = [];
  const save = (options: { from: VirtualDataset.T; rawSql: string }): void => {
    const { from, rawSql } = options;
    if (stored.rawSql !== rawSql && stored.rawSql !== from.rawSql) {
      keptQueries.push(stored.rawSql);
    }
    saveCount += 1;
    stored = {
      ...stored,
      rawSql,
      updatedAt: `2027-01-01T00:00:0${saveCount}.123456+00:00`,
    };
  };
  return {
    getStored: () => {
      return stored;
    },
    getKeptQueries: () => {
      return keptQueries;
    },
    save,
    saveAsColleague: () => {
      save({ from: stored, rawSql: "SELECT colleague" });
    },
  };
}

/** One loaded Explorer page, of which a reload leaves only the URL. */
export type ExplorerPage = {
  dispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  getState: () => ReturnType<typeof DataExplorerStateManager.useState>;
  /** Every search that the page wrote to the URL, oldest first. */
  writtenSearches: readonly DataExplorerUrlSearch[];
  getSearch: () => DataExplorerUrlSearch;
  close: () => void;
};

function ExplorerPageWrapper({ children }: { children: ReactNode }): ReactNode {
  const [queryClient] = useState(() => {
    return new QueryClient();
  });
  return (
    <TestProviders>
      <QueryClientProvider client={queryClient}>
        <ModalsProvider>
          <DataExplorerStateManager.Provider>
            {children}
            <Menu>
              <Menu.Target>
                <button type="button">Save menu</button>
              </Menu.Target>
              <Menu.Dropdown>
                <DataExplorerOpenDatasetMenuItems />
              </Menu.Dropdown>
            </Menu>
          </DataExplorerStateManager.Provider>
        </ModalsProvider>
      </QueryClientProvider>
    </TestProviders>
  );
}

/** Loads a page that keeps its state and this URL in step, as the app does. */
function _loadPage(initialSearch: DataExplorerUrlSearch): ExplorerPage {
  const writtenSearches: DataExplorerUrlSearch[] = [];
  const { result, unmount } = renderHook(
    () => {
      const [urlSearch, setUrlSearch] = useState(initialSearch);
      useDataExplorerUrlSync({
        urlSearch,
        navigate: ({ search }) => {
          writtenSearches.push(search);
          setUrlSearch(search);
        },
      });
      return DataExplorerStateManager.useContext();
    },
    { wrapper: ExplorerPageWrapper },
  );
  return {
    dispatch: result.current[1],
    getState: () => {
      return result.current[0];
    },
    writtenSearches,
    getSearch: () => {
      return writtenSearches.at(-1) ?? initialSearch;
    },
    close: unmount,
  };
}

/** Opens a dataset in a new page, as the list of saved datasets does. */
export function openDataset(
  seenVirtualDataset: VirtualDataset.T,
): ExplorerPage {
  const page = _loadPage({});
  act(() => {
    page.dispatch.setRawSql(seenVirtualDataset.rawSql);
    page.dispatch.setOpenDataset({
      datasetId: DATASET.id,
      name: DATASET.name,
      sourceType: "virtual",
      virtualDatasetId: seenVirtualDataset.id,
      seenDataset: DATASET,
      seenVirtualDataset,
    });
  });
  return page;
}

/** Replaces the query on the page, as the SQL editor does. */
export function typeQuery(page: ExplorerPage, rawSql: string): void {
  act(() => {
    page.dispatch.setRawSql(rawSql);
  });
}

/** Loads the text of a link in a new page, and waits for the open dataset. */
export async function openLink(
  search: DataExplorerUrlSearch,
): Promise<ExplorerPage> {
  const link = new URLSearchParams(
    JSON.parse(JSON.stringify(search)) as Record<string, string>,
  ).toString();
  const page = _loadPage(
    DataExplorerSearchSchema.parse(
      Object.fromEntries(new URLSearchParams(link)),
    ),
  );
  await waitFor(() => {
    expect(page.getState().openDataset).toBeDefined();
  });
  return page;
}

/** Closes the page and loads its URL again. */
export async function reload(page: ExplorerPage): Promise<ExplorerPage> {
  page.close();
  return await openLink(page.getSearch());
}

/** Chooses an item of the Save menu, which closes the menu. */
export async function chooseMenuItem(name: string): Promise<void> {
  fireEvent.click(screen.getByText("Save menu"));
  fireEvent.click(await screen.findByRole("menuitem", { name }));
}

/** Returns the link without some parts of `od`, as older links were. */
export function omitFromOpenDatasetParam(
  search: DataExplorerUrlSearch,
  omittedKeys: readonly string[],
): DataExplorerUrlSearch {
  const openDatasetParam = JSON.parse(search.od!) as object;
  return {
    ...search,
    od: JSON.stringify(openDatasetParam, (key, value: unknown) => {
      return omittedKeys.includes(key) ? undefined : value;
    }),
  };
}
