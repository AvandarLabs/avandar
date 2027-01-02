import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  applyEdit,
  clearDatasetViewMocks,
  datasetViewMocks,
  LOADED_DATASET,
  openField,
  renderPage,
  resetDatasetViewMocks,
  saveField,
} from "@/views/DataManagerApp/DatasetMetaView/__tests__/DatasetMetaView.fixtures";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";

describe("DatasetMetaView", () => {
  beforeEach(resetDatasetViewMocks);

  afterEach(clearDatasetViewMocks);

  describe.each([
    {
      edited: { field: "description", key: "description" },
      savedBefore: { field: "dataset name", key: "name" },
    },
    {
      edited: { field: "dataset name", key: "name" },
      savedBefore: { field: "description", key: "description" },
    },
  ] as const)(
    "when a colleague's $edited.field loads while the field is open",
    ({ edited, savedBefore }) => {
      const originalText = LOADED_DATASET[edited.key] ?? "";

      /** Opens the field, types `typedText` if given, and loads the change. */
      const _editThenReload = async (
        typedText?: string,
      ): Promise<{
        input: HTMLElement;
        loadText: (text: string) => void;
      }> => {
        const { rerender } = renderPage();
        await saveField({ field: savedBefore.field, value: "Saved before" });
        const input = await openField(edited.field);
        if (typedText !== undefined) {
          fireEvent.change(input, { target: { value: typedText } });
        }
        const loadText = (text: string) => {
          const reloaded = {
            ...LOADED_DATASET,
            [savedBefore.key]: "Saved before",
            [edited.key]: text,
          };
          rerender(<DatasetMetaView dataset={reloaded} />);
        };
        loadText("Written by a colleague");
        return { input, loadText };
      };

      it("keeps the text that is being typed", async () => {
        const { input } = await _editThenReload("My draft");

        expect(input).toHaveValue("My draft");
      });

      it("saves against the text that the person saw", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

        await waitFor(() => {
          expect(datasetViewMocks.updateDataset).toHaveBeenLastCalledWith({
            from: applyEdit({
              from: LOADED_DATASET,
              data: { [savedBefore.key]: "Saved before" },
            }),
            data: { [edited.key]: "My draft" },
          });
        });
      });

      it.each([
        { edit: "a typed edit", typedText: "My draft" },
        { edit: "an untouched edit", typedText: undefined },
      ])(
        "shows each text that loads after $edit is canceled",
        async ({ typedText }) => {
          const { input, loadText } = await _editThenReload(typedText);
          fireEvent.keyDown(input, { key: "Escape" });
          expect(
            screen.getByRole("button", { name: /Written by a colleague/ }),
          ).toBeVisible();

          loadText("Written later");

          expect(
            screen.getByRole("button", { name: /Written later/ }),
          ).toBeVisible();
        },
      );

      it("keeps the original text when the person types it again", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.change(input, { target: { value: originalText } });

        expect(input).toHaveValue(originalText);
      });

      it("shows the loaded text, unsaved, once the original is confirmed", async () => {
        const { input } = await _editThenReload("My draft");
        fireEvent.change(input, { target: { value: originalText } });
        // A save starts after the key press, so let it start if there is one.
        await act(async () => {
          fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
        });

        expect(
          screen.getByRole("button", { name: /Written by a colleague/ }),
        ).toBeVisible();
        expect(datasetViewMocks.updateDataset).toHaveBeenCalledOnce();
      });
    },
  );

  it("shows no unsaved description after a save that failed", async () => {
    datasetViewMocks.updateDataset.mockRejectedValueOnce(
      new Error("Failed to fetch"),
    );
    renderPage();

    await saveField({ field: "description", value: "My draft" });
    await waitFor(() => {
      expect(datasetViewMocks.notifyError).toHaveBeenCalledOnce();
    });

    expect(screen.queryByText("My draft")).not.toBeInTheDocument();
  });

  it("says why an edit that the server refused was not saved", async () => {
    datasetViewMocks.updateDataset.mockRejectedValueOnce(
      new SyncApplyError({
        code: "operation_refused",
        reason: "forbidden",
        message: "new row violates a database rule",
        operationId: "11111111-1111-4111-8111-111111111111",
        table: "datasets",
      }),
    );
    renderPage();

    await saveField({ field: "description", value: "My draft" });

    await waitFor(() => {
      expect(datasetViewMocks.notifyError).toHaveBeenCalledWith({
        title: "Your change was not saved",
        message:
          "You do not have permission to make this change. Ask a workspace admin for access.",
      });
    });
  });
});
