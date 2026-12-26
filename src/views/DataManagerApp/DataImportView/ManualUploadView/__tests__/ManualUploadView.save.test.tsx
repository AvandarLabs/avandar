import { Model } from "@avandar/models";
import { sleep } from "@avandar/utils";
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

/** The error the RPC client throws for a given PostgREST error payload. */
function _makeRpcError(payload: { code?: string; message: string }): Error {
  return new Error(`serverApi.rpc failed: ${payload.message}`, {
    cause: payload,
  });
}

// The server refused the insert, so nothing was written.
const SERVER_REJECTION = _makeRpcError({
  code: "42501",
  message: "permission denied",
});

// The request may have committed: no database answer ever arrived.
const LOST_RESPONSE = _makeRpcError({
  code: "",
  message: "TypeError: Failed to fetch",
});

const DUPLICATE_ID = _makeRpcError({
  code: "23505",
  message: "duplicate key value violates unique constraint",
});

async function _renderWorkbookForm(): Promise<
  ReturnType<typeof renderWithProviders> & { button: HTMLElement }
> {
  vi.mocked(useCurrentUser).mockReturnValue({
    id: "00000000-0000-4000-8000-000000000001",
  } as User.T);
  vi.mocked(useCurrentWorkspace).mockReturnValue({
    id: "00000000-0000-4000-8000-000000000002",
    slug: "workspace",
  } as Workspace.WithSubscription);
  dropLocalDatasetMock.mockClear();
  vi.mocked(DatasetClient.insertXlsxFileDataset).mockReset();
  startXlsxImportMock.mockResolvedValue({
    sheets: ["North"],
    defaultSheet: "North",
    columns: [columnSchema("cases", "BIGINT")],
    previewRows: [{ cases: 1 }],
  });
  const view = renderWithProviders(
    <ManualUploadView initialFile={new File(["workbook"], "cases.xlsx")} />,
  );
  const button = await screen.findByRole("button", { name: "Save Dataset" });
  return { ...view, button };
}

/** Submits the form and returns the insert, which stays pending. */
async function _submitSave(
  button: HTMLElement,
): Promise<{ insert: PromiseWithResolvers<Dataset.T>; datasetId: Dataset.Id }> {
  const insert = Promise.withResolvers<Dataset.T>();
  const insertMock = vi.mocked(DatasetClient.insertXlsxFileDataset);
  const numCalls = insertMock.mock.calls.length;
  insertMock.mockReturnValueOnce(insert.promise);
  await waitFor(() => {
    return expect(button).toBeEnabled();
  });
  fireEvent.click(button);
  await waitFor(() => {
    return expect(insertMock).toHaveBeenCalledTimes(numCalls + 1);
  });
  return { insert, datasetId: insertMock.mock.calls.at(-1)![0].datasetId };
}

/** Lets the save's rejection handlers and any queued cleanup run. */
async function _settle(callback: () => void): Promise<void> {
  await act(async () => {
    callback();
    await sleep(0);
  });
}

describe("workbook pending save", () => {
  it.each([
    { name: "a successful save", error: undefined, isDropped: false },
    { name: "a rejected save", error: SERVER_REJECTION, isDropped: true },
    { name: "a lost response", error: LOST_RESPONSE, isDropped: false },
  ])(
    "drops a workbook whose save ends after unmount only if rejected: $name",
    async ({ error, isDropped }) => {
      const { button, unmount } = await _renderWorkbookForm();
      const { insert, datasetId } = await _submitSave(button);
      await _settle(unmount);
      expect(dropLocalDatasetMock).not.toHaveBeenCalled();

      await _settle(() => {
        if (error) {
          insert.reject(error);
        } else {
          insert.resolve(
            Model.make("Dataset", {
              id: datasetId,
              name: "cases",
            }) as Dataset.T,
          );
        }
      });

      expect(dropLocalDatasetMock.mock.calls).toEqual(
        isDropped ? [[{ datasetId }]] : [],
      );
    },
  );

  it.each([
    { name: "a rejected save", errors: [SERVER_REJECTION], isDropped: true },
    { name: "a lost response", errors: [LOST_RESPONSE], isDropped: false },
    {
      name: "a lost response then a duplicate id",
      errors: [LOST_RESPONSE, DUPLICATE_ID],
      isDropped: false,
    },
    {
      name: "a lost response then a rejected retry",
      errors: [LOST_RESPONSE, SERVER_REJECTION],
      isDropped: false,
    },
    {
      name: "a duplicate id alone",
      errors: [DUPLICATE_ID],
      isDropped: false,
    },
  ])(
    "cleans up on leaving only if the server cannot hold it after $name",
    async ({ errors, isDropped }) => {
      const { button, unmount } = await _renderWorkbookForm();
      const datasetIds: Dataset.Id[] = [];
      for (const error of errors) {
        const { insert, datasetId } = await _submitSave(button);
        datasetIds.push(datasetId);
        await _settle(() => {
          insert.reject(error);
        });
      }
      // Every retry targets the same local dataset.
      expect(new Set(datasetIds).size).toBe(1);

      await _settle(unmount);

      expect(dropLocalDatasetMock.mock.calls).toEqual(
        isDropped ? [[{ datasetId: datasetIds[0] }]] : [],
      );
    },
  );

  it("keeps the rows when a retry succeeds after a lost response", async () => {
    const { button, unmount } = await _renderWorkbookForm();
    const first = await _submitSave(button);
    await _settle(() => {
      first.insert.reject(LOST_RESPONSE);
    });
    const retry = await _submitSave(button);
    expect(retry.datasetId).toBe(first.datasetId);
    await _settle(() => {
      retry.insert.resolve(
        Model.make("Dataset", {
          id: retry.datasetId,
          name: "cases",
        }) as Dataset.T,
      );
    });

    await _settle(unmount);

    expect(dropLocalDatasetMock).not.toHaveBeenCalled();
  });
});

await vi.hoisted(async () => {
  await import("../ManualUploadViewTestHelpers");
});
