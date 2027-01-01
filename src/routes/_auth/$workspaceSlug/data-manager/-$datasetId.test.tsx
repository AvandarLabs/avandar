import { Model } from "@avandar/models";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { EditableDescriptionState } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";

const { updateDataset } = vi.hoisted(() => {
  return { updateDataset: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: {} };
});
vi.mock("@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData", () => {
  return {
    useDatasetMetaData: () => {
      return { updateDataset, isUpdatePending: false };
    },
  };
});
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions",
  () => {
    return {
      DatasetMetaHeaderActions: () => {
        return null;
      },
    };
  },
);
vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetaRail", () => {
  return {
    DatasetMetaRail: () => {
      return null;
    },
  };
});
vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetaTabs", async () => {
  const { EditableDisplayText } = await import("@avandar/ui");
  return {
    DatasetMetaTabs: ({
      descriptionField,
    }: {
      descriptionField: EditableDescriptionState;
    }) => {
      return (
        <EditableDisplayText
          name="description"
          textarea
          value={descriptionField.description}
          onChange={descriptionField.onChange}
          onSave={descriptionField.onSave}
          onCancel={descriptionField.onCancel}
        />
      );
    },
  };
});

const { Route } = await import("./$datasetId");

function _createDataset({
  id,
  name,
  description,
}: Readonly<{ id: string; name: string; description: string }>): Dataset.T {
  return Model.make("Dataset", {
    id: id as Dataset.Id,
    name,
    description,
    dateOfLastSync: undefined,
    isRestricted: false,
    sourceType: "csv_file",
    ownerId: "user-1" as User.Id,
    ownerProfileId: "profile-1" as UserProfile.Id,
    workspaceId: "workspace-1" as Workspace.Id,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });
}

const FIRST_DATASET = _createDataset({
  id: "dataset-1",
  name: "First dataset",
  description: "First description",
});
const SECOND_DATASET = _createDataset({
  id: "dataset-2",
  name: "Second dataset",
  description: "Second description",
});

afterEach(() => {
  vi.restoreAllMocks();
  updateDataset.mockReset();
});

describe("Dataset metadata navigation", () => {
  it.each([
    {
      field: "dataset name",
      newValue: "Renamed dataset",
      savedValue: "Second dataset",
      ctrlKey: false,
    },
    {
      field: "description",
      newValue: "Edited description",
      savedValue: "Second description",
      ctrlKey: true,
    },
  ])(
    "keeps the current dataset's $field when an earlier dataset's save fails",
    ({ field, newValue, savedValue, ctrlKey }) => {
      const loaderData = vi
        .spyOn(Route, "useLoaderData")
        .mockReturnValue(FIRST_DATASET);
      const DatasetPage = Route.options.component;
      if (!DatasetPage) {
        throw new Error("The dataset route must define a component.");
      }
      const { rerender } = render(<DatasetPage />);
      fireEvent.click(
        screen.getByRole("button", { name: new RegExp(`Edit ${field}`) }),
      );
      const input = screen.getByRole("textbox", { name: field });
      fireEvent.change(input, { target: { value: newValue } });
      fireEvent.keyDown(input, { key: "Enter", ctrlKey });
      expect(updateDataset).toHaveBeenCalledOnce();
      const { onError, onSettled } = updateDataset.mock.calls[0]![1];

      loaderData.mockReturnValue(SECOND_DATASET);
      rerender(<DatasetPage />);
      act(() => {
        onError?.();
        onSettled?.();
      });
      expect(
        screen.getByRole("button", { name: new RegExp(savedValue) }),
      ).toBeInTheDocument();
    },
  );
});
