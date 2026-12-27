import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { TestProviders } from "@/test-utils";
import { DataExplorerSaveMenu } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveMenu";
import type { ComponentProps } from "react";

const mocks = vi.hoisted(() => ({ update: vi.fn(), clear: vi.fn() }));
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => ({ VirtualDatasetClient: { update: mocks.update } }));
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => ({ DatasetClient: { QueryKeys: { getAll: () => ["datasets"] }, useFullDelete: () => [vi.fn(), false] } }));
vi.mock("@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches", () => ({ clearVirtualDatasetCaches: mocks.clear }));
vi.mock("@/hooks/users/useCurrentUser", () => ({ useCurrentUser: () => ({ id: "user" }) }));
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => ({ useCurrentWorkspace: () => ({ id: "workspace" }) }));
vi.mock("@/components/Nux/NuxTour/useNuxExplorerSaveMenu", () => ({ useNuxExplorerSaveMenu: () => ({ shouldHoldOpen: false, shouldForceCreateMode: false }) }));

vi.mock("@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager", () => ({ DataExplorerStateManager: { useState: () => ({ openDataset: { datasetId: "dataset", name: "Dataset", virtualDatasetId: "virtual" }, rawSql: "SELECT 1", vizConfig: {}, columnBindings: {} }), useDispatch: () => ({}) } }));
vi.mock("@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError", () => ({ useNotifyDatasetDeleteError: () => vi.fn() }));

describe("DataExplorerSaveMenu", () => {
  it("keeps save disabled when the dropdown reopens during cache clearing", async () => {
    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected network call"); }));
    let finish!: () => void;
    mocks.update.mockResolvedValue({});
    mocks.clear.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    const props = { savableSql: "SELECT 1", queryResultData: [], queryResultColumns: [], dateColumns: new Set(), workspaceSlug: "workspace" } as ComponentProps<typeof DataExplorerSaveMenu>;
    render(<QueryClientProvider client={AvaQueryClient}><TestProviders><DataExplorerSaveMenu {...props} /></TestProviders></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Save: Dataset" }));
    await waitFor(() => expect(mocks.clear).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole("menuitem", { name: "Save: Dataset" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("menuitem", { name: "Save: Dataset" })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Save: Dataset" })).toBeEnabled());
    vi.unstubAllGlobals();
  });
});
