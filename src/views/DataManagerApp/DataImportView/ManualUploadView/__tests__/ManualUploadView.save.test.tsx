import { describe, expect, it, vi } from "vitest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { ManualUploadView } from "../ManualUploadView";
import {
  columnSchema,
  startXlsxImportMock,
  dropLocalDatasetMock,
  renderWithProviders,
} from "../ManualUploadViewTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

describe("workbook pending save", () => {
  it.each([true, false])(
    "protects the exact request after submit and unmount (success=%s)",
    async (success) => {
      vi.mocked(useCurrentUser).mockReturnValue({
        id: "00000000-0000-4000-8000-000000000001",
      } as User.T);
      vi.mocked(useCurrentWorkspace).mockReturnValue({
        id: "00000000-0000-4000-8000-000000000002",
        slug: "workspace",
      } as Workspace.WithSubscription);
      dropLocalDatasetMock.mockClear();
      startXlsxImportMock.mockResolvedValue({
        sheets: ["North"],
        defaultSheet: "North",
        columns: [columnSchema("cases", "BIGINT")],
        previewRows: [{ cases: 1 }],
      });
      const insert = Promise.withResolvers<Dataset.T>();
      vi.mocked(DatasetClient.insertXlsxFileDataset).mockReturnValueOnce(
        insert.promise,
      );
      const { unmount } = renderWithProviders(
        <ManualUploadView initialFile={new File(["workbook"], "cases.xlsx")} />,
      );
      const button = await screen.findByRole("button", {
        name: "Save Dataset",
      });
      fireEvent.click(button);
      await waitFor(() => {
        return expect(DatasetClient.insertXlsxFileDataset).toHaveBeenCalled();
      });
      const datasetId = vi
        .mocked(DatasetClient.insertXlsxFileDataset)
        .mock.calls.at(-1)![0].datasetId;
      await act(async () => {
        unmount();
      });
      expect(dropLocalDatasetMock).not.toHaveBeenCalledWith({ datasetId });
      await act(async () => {
        if (success) {
          insert.resolve({ id: datasetId, name: "cases" } as Dataset.T);
        } else {
          insert.reject(new Error("insert failed"));
        }
      });
      if (success) {
        expect(dropLocalDatasetMock).not.toHaveBeenCalledWith({ datasetId });
      } else {
        await waitFor(() => {
          return expect(dropLocalDatasetMock).toHaveBeenCalledWith({
            datasetId,
          });
        });
      }
      vi.mocked(DatasetClient.insertXlsxFileDataset).mockClear();
    },
  );
});

await vi.hoisted(async () => {
  await import("../ManualUploadViewTestHelpers");
});
