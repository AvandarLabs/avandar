import { vi } from "vitest";

const { saveDatasetMock: hoistedSaveDatasetMock } = vi.hoisted(() => {
  return {
    saveDatasetMock: vi.fn(),
  };
});

vi.mock("../useSaveDataset/useSaveDataset", async () => {
  const { useMutation } = await import("@avandar/query-hooks");
  return {
    ParseCsvOptions: {},
    ParseXlsxOptions: {},
    ParseGoogleSheetsOptions: {},
    useSaveDataset: () => {
      return useMutation({
        mutationFn: (values: unknown) => {
          return Promise.resolve(hoistedSaveDatasetMock(values));
        },
        onError: () => {
          // Suppress default query-hooks error toast; tests assert the inline
          // save alert and mutation lifecycle directly.
        },
      });
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: (): string[] => {
          return ["datasets"];
        },
      },
    },
  };
});

vi.mock("@/lib/ui/viz/DataGrid", async () => {
  const { createElement } = await import("react");
  return {
    DataGrid: function DataGridMock() {
      return createElement("div", { "data-testid": "data-grid-mock" });
    },
  };
});

/** Stands in for the save mutation while the real form is exercised. */
export const saveDatasetMock = hoistedSaveDatasetMock;
