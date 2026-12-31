// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { modals } from "@mantine/modals";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { useSyncLocalDatasets } from "@/components/layouts/RootLayout/useRootWorkspaceChecks/useSyncLocalDatasets/useSyncLocalDatasets";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { ReactNode } from "react";

const DATASET_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const FIRST_PERSON_ID = "33333333-3333-4333-8333-333333333333";
const SECOND_PERSON_ID = "44444444-4444-4444-8444-444444444444" as User.Id;

// The database copies its rows with Node's `structuredClone`, which knows
// Node's Blob and not the one of happy-dom.
await vi.hoisted(async () => {
  const { Blob: NodeBlob } = await import("node:buffer");
  // oxlint-disable-next-line avandar/no-double-assertion -- two Blob types
  globalThis.Blob = NodeBlob as unknown as typeof Blob;
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  const datasets = [{ id: "11111111-1111-4111-8111-111111111111" }];
  return {
    DatasetClient: {
      useGetAll: () => {
        return [datasets, false];
      },
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  const user = { id: "44444444-4444-4444-8444-444444444444" };
  return {
    useCurrentUser: () => {
      return user;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  const workspace = { id: "22222222-2222-4222-8222-222222222222" };
  return {
    useCurrentWorkspace: () => {
      return workspace;
    },
  };
});

function _wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <QueryClientProvider client={AvaQueryClient}>
      {children}
    </QueryClientProvider>
  );
}

beforeEach(() => {
  AvaQueryClient.clear();
  SignedInPerson.setId(SECOND_PERSON_ID);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("opens a dataset that somebody else stored in this browser, without asking for its file", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const openModal = vi.spyOn(modals, "open").mockReturnValue("modal");
  const row = {
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    userId: FIRST_PERSON_ID,
    parseStatus: "ready",
    parquetData: new Blob(["PAR1 rows PAR1"]),
    sourceFileName: "sales.csv",
  };
  await AvaDexie.DB.table("LocalDataset").put(row);

  renderHook(useSyncLocalDatasets, { wrapper: _wrapper });
  await waitFor(() => {
    const [query] = AvaQueryClient.getQueryCache().findAll({
      queryKey: ["missing-datasets"],
    });
    expect(query?.state.data).toEqual([]);
  });

  const dataset = await LocalDatasetClient.getById({
    id: DATASET_ID as Dataset.Id,
  });
  await expect(dataset?.parquetData?.text()).resolves.toBe("PAR1 rows PAR1");
  expect(openModal).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  await expect(
    AvaDexie.DB.table("LocalDataset").get(DATASET_ID),
  ).resolves.toEqual(row);
});
