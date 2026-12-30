/** Data page creation and appending charts to existing data pages. */
import { prop, propEq } from "@avandar/utils";
import { beforeEach, describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageSaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { act, fireEvent, screen, waitFor, within } from "@/test-utils";
import { saveToDataPageMocks } from "./SaveToDataPageModal.mocks";
import { SaveToDataPageModalTestFixtures } from "./SaveToDataPageModalTestFixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

const { makeDataPage: _makeDataPage, renderModal } =
  SaveToDataPageModalTestFixtures;
const {
  insertMock,
  updateMock,
  getByIdMock,
  useGetAllMock,
  useInsertConfigSpy,
  useUpdateConfigSpy,
  notifyError,
} = saveToDataPageMocks;

function _deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => {};
  const promise = new Promise<void>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

describe("SaveToDataPageModal", () => {
  beforeEach(() => {
    insertMock.mockClear();
    updateMock.mockReset().mockImplementation(async ({ id, data }) => {
      const dataPages: DataPage.T[] = useGetAllMock()[0] ?? [];
      const matched = dataPages.find(propEq("id", id));
      if (!matched) {
        throw new Error("Dashboard unavailable");
      }
      return { ...matched, ...data };
    });
    getByIdMock.mockReset().mockImplementation(async ({ id }) => {
      const dataPages: DataPage.T[] = useGetAllMock()[0] ?? [];
      return dataPages.find(propEq("id", id));
    });
    useGetAllMock.mockReset();
    useInsertConfigSpy.mockClear();
    useUpdateConfigSpy.mockClear();
    notifyError.mockClear();
  });

  describe("when the user has no dashboards", () => {
    beforeEach(() => {
      useGetAllMock.mockReturnValue([[], false]);
    });

    it("defaults to create mode with no back link", () => {
      renderModal();

      expect(
        screen.getByText(/we'll add this visualization to your new dashboard/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /back to dashboards/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText(/search dashboards/i),
      ).not.toBeInTheDocument();
    });

    it("prefills the name with 'Untitled dashboard'", () => {
      renderModal();

      const input = screen.getByLabelText(
        /dashboard name/i,
      ) as HTMLInputElement;
      expect(input.value).toBe("Untitled dashboard");
    });

    it("creates the dashboard with the DataViz block as the only content entry", async () => {
      const { onClose } = renderModal();

      const input = screen.getByLabelText(/dashboard name/i);
      fireEvent.change(input, { target: { value: "My new board" } });

      fireEvent.click(
        screen.getByRole("button", { name: /create dashboard & save/i }),
      );

      await waitFor(() => {
        return expect(insertMock).toHaveBeenCalledTimes(1);
      });
      const insertArgs = insertMock.mock.calls[0]![0];
      type InsertedBlock = {
        type: string;
        props: { nlQuery: { rawSql: string } };
      };
      const insertedConfig = insertArgs.data.config as {
        content: InsertedBlock[];
        root: { props: { title: string } };
      };
      expect(insertedConfig.content).toHaveLength(1);
      expect(insertedConfig.content[0]!.type).toBe("DataViz");
      expect(insertedConfig.content[0]!.props.nlQuery.rawSql).toBe("SELECT 1");
      expect(insertedConfig.root.props.title).toBe("My new board");
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("when the user has dashboards", () => {
    const dataPageA = _makeDataPage({
      id: "00000000-0000-4000-8000-000000000010" as DataPage.Id,
      name: "Alpha board",
    });
    const dataPageB = _makeDataPage({
      id: "00000000-0000-4000-8000-000000000011" as DataPage.Id,
      name: "Beta board",
    });

    beforeEach(() => {
      useGetAllMock.mockReturnValue([[dataPageA, dataPageB], false]);
    });

    it("defaults to list mode and renders one row per dashboard", () => {
      renderModal();

      expect(
        screen.getByText(/pick a dashboard, or create a new one/i),
      ).toBeInTheDocument();
      const listbox = screen.getByRole("listbox", { name: /dashboards/i });
      const rows = within(listbox).getAllByRole("option");
      expect(rows).toHaveLength(2);
      expect(rows[0]!).toHaveTextContent("Alpha board");
      expect(rows[1]!).toHaveTextContent("Beta board");
    });

    it("filters rows as the user types in the search", () => {
      renderModal();

      fireEvent.change(screen.getByPlaceholderText(/search dashboards/i), {
        target: { value: "beta" },
      });

      const listbox = screen.getByRole("listbox");
      const rows = within(listbox).getAllByRole("option");
      expect(rows).toHaveLength(1);
      expect(rows[0]!).toHaveTextContent("Beta board");
    });

    it("keeps Save disabled until a dashboard is selected, then appends the block on save", async () => {
      const { onClose } = renderModal();

      const saveButton = screen.getByRole("button", {
        name: /save to dashboard/i,
      });
      expect(saveButton).toBeDisabled();

      const listbox = screen.getByRole("listbox");
      const rows = within(listbox).getAllByRole("option");
      fireEvent.click(rows[1]!);
      expect(saveButton).not.toBeDisabled();

      fireEvent.click(saveButton);

      await waitFor(() => {
        return expect(updateMock).toHaveBeenCalledTimes(1);
      });
      const updateArgs = updateMock.mock.calls[0]![0];
      expect(updateArgs.id).toBe(dataPageB.id);

      const updatedConfig = updateArgs.data.config as {
        content: Array<{ type: string }>;
      };
      expect(updatedConfig.content).toHaveLength(2);
      expect(updatedConfig.content[0]!.type).toBe("HeadingBlock");
      expect(updatedConfig.content[1]!.type).toBe("DataViz");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("switches to create mode with a Back link when '+ Create new dashboard' is clicked", () => {
      renderModal();

      fireEvent.click(
        screen.getByRole("button", { name: /create new dashboard/i }),
      );

      expect(
        screen.getByText(/we'll add this visualization to your new dashboard/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /back to dashboards/i }),
      ).toBeInTheDocument();
    });

    it("waits for a pending editor save, reads the latest dashboard, and keeps both blocks", async () => {
      const editor = _deferred();
      const update = _deferred();
      let stored = dataPageB;
      DataPageSaveOrder.enqueueLatestSave({
        dataPageId: dataPageB.id,
        prepare: async () => {
          return dataPageB;
        },
        commit: async () => {
          await editor.promise;
          stored = _makeDataPage({
            ...dataPageB,
            config: createPartialDoubleForTest<DataPage.T["config"]>({
              ...(dataPageB.config as object),
              content: [
                { type: "HeadingBlock", props: { id: "h-1", text: "Pre" } },
                { type: "HeadingBlock", props: { id: "h-2", text: "Editor" } },
              ],
            }),
          });
        },
      });
      getByIdMock.mockImplementation(async () => {
        return stored;
      });
      updateMock.mockImplementation(async ({ data }) => {
        await update.promise;
        stored = { ...stored, ...data };
        return stored;
      });
      try {
        const { onClose } = renderModal();
        fireEvent.click(
          within(screen.getByRole("listbox")).getAllByRole("option")[1]!,
        );
        const saveButton = screen.getByRole("button", {
          name: /save to dashboard/i,
        });
        await act(async () => {
          fireEvent.click(saveButton);
        });
        expect(getByIdMock).not.toHaveBeenCalled();
        expect(updateMock).not.toHaveBeenCalled();
        expect(saveButton).toBeDisabled();
        let hasOpened = false;
        const opening = DataPageSaveOrder.waitForSaves(dataPageB.id).then(
          () => {
            hasOpened = true;
          },
        );

        await act(async () => {
          editor.resolve();
        });
        await waitFor(() => {
          expect(updateMock).toHaveBeenCalledOnce();
        });
        expect(getByIdMock).toHaveBeenCalledWith({ id: dataPageB.id });
        expect(hasOpened).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
        await act(async () => {
          update.resolve();
          await opening;
        });
        await waitFor(() => {
          expect(onClose).toHaveBeenCalledOnce();
        });
        const { content } = stored.config as {
          content: Array<{ type: string }>;
        };
        expect(content.map(prop("type"))).toEqual([
          "HeadingBlock",
          "HeadingBlock",
          "DataViz",
        ]);
        expect(stored.config).toMatchObject({
          root: { props: { title: "Existing" } },
        });
        expect(notifyError).not.toHaveBeenCalled();
      } finally {
        editor.resolve();
        update.resolve();
        await DataPageSaveOrder.waitForSaves(dataPageB.id);
      }
    });

    it.each(["read", "update"] as const)(
      "reports one %s failure and allows another append without closing",
      async (failure) => {
        if (failure === "read") {
          getByIdMock.mockRejectedValueOnce("Read failed");
        } else {
          updateMock.mockRejectedValueOnce(new Error("Update failed"));
        }
        const { onClose } = renderModal();
        fireEvent.click(
          within(screen.getByRole("listbox")).getAllByRole("option")[1]!,
        );
        const saveButton = screen.getByRole("button", {
          name: /save to dashboard/i,
        });
        fireEvent.click(saveButton);
        await waitFor(() => {
          expect(notifyError).toHaveBeenCalledOnce();
        });
        expect(notifyError).toHaveBeenCalledWith(
          failure === "read"
            ? "Failed to save to dashboard: Read failed"
            : "Failed to save to dashboard: Update failed",
        );
        expect(onClose).not.toHaveBeenCalled();
        if (failure === "read") {
          expect(updateMock).not.toHaveBeenCalled();
        }
        await waitFor(() => {
          expect(saveButton).not.toBeDisabled();
        });
        fireEvent.click(saveButton);
        await waitFor(() => {
          expect(onClose).toHaveBeenCalledOnce();
        });
        await DataPageSaveOrder.waitForSaves(dataPageB.id);
        expect(notifyError).toHaveBeenCalledOnce();
      },
    );

    it("returns to list mode when Back is clicked", () => {
      renderModal();
      fireEvent.click(
        screen.getByRole("button", { name: /create new dashboard/i }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: /back to dashboards/i }),
      );

      expect(
        screen.getByText(/pick a dashboard, or create a new one/i),
      ).toBeInTheDocument();
      expect(screen.getByRole("listbox")).toBeInTheDocument();
    });

    it("opens in create mode with no Back link when forceCreateMode is set", () => {
      renderModal({ forceCreateMode: true });

      expect(
        screen.getByText(/we'll add this visualization to your new dashboard/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /back to dashboards/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText(/search dashboards/i),
      ).not.toBeInTheDocument();
      expect(
        document.querySelector('[data-nux="explorer-save-to-data-page-modal"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /create dashboard & save/i }),
      ).toHaveAttribute("data-nux", "explorer-create-data-page-button");
    });
  });
});

it("leaves new-format pages out of the chart destination picker", () => {
  saveToDataPageMocks.useGetAllMock.mockReturnValue([
    [
      SaveToDataPageModalTestFixtures.makeDataPage(),
      SaveToDataPageModalTestFixtures.makeDataPage({
        name: "New editor page",
        config: {},
      }),
    ],
    false,
  ]);
  SaveToDataPageModalTestFixtures.renderModal();
  expect(screen.queryByText("New editor page")).toBeNull();
  expect(screen.getByText("Existing Dashboard")).toBeTruthy();
});
