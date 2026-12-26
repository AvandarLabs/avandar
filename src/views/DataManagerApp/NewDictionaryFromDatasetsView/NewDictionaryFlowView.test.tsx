import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { fireEvent, render, screen } from "@/test-utils";
import { NewDictionaryFlowView } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/NewDictionaryFlowView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { NewDictionarySources } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionarySources";

const DATASET_ID = uuid<Dataset.Id>();

const { navigateMock, sourcesState } = vi.hoisted(() => {
  return {
    navigateMock: vi.fn(),
    sourcesState: {
      value: {
        datasets: [],
        columnsByDatasetId: new Map(),
        isLoading: false,
      } as NewDictionarySources,
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-id", slug: "demo" };
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return navigateMock;
    },
  };
});
vi.mock(
  "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionarySources",
  () => {
    return {
      useNewDictionarySources: () => {
        return sourcesState.value;
      },
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionaryFlow",
  () => {
    return {
      useNewDictionaryFlow: () => {
        return {};
      },
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/NewDictionaryFromDatasetsView/NewDictionaryStepBody",
  () => {
    return {
      NewDictionaryStepBody: () => {
        return null;
      },
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/NewDictionaryFromDatasetsView/NewDictionaryStepper/NewDictionaryStepper",
  () => {
    return {
      NewDictionaryStepper: () => {
        return null;
      },
    };
  },
);

/** A workspace dataset with the fields the flow's Pick step reads. */
function _createDataset(options: { id: Dataset.Id; name: string }): Dataset.T {
  const now = "2026-01-01T00:00:00.000Z";
  return Model.make("Dataset", {
    id: options.id,
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: options.name,
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: uuid<Workspace.Id>(),
  });
}

function _setSources(options: {
  isLoading: boolean;
  datasets: Array<{ id: Dataset.Id; name: string }>;
}): void {
  sourcesState.value = {
    datasets: options.datasets.map((dataset) => {
      return _createDataset(dataset);
    }),
    columnsByDatasetId: new Map(),
    isLoading: options.isLoading,
  };
}

describe("NewDictionaryFlowView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("titles the flow neutrally while the origin dataset loads", () => {
    _setSources({ isLoading: true, datasets: [] });
    render(<NewDictionaryFlowView originDatasetId={DATASET_ID} />);
    expect(
      screen.getByRole("heading", { name: "New dictionary" }),
    ).toBeInTheDocument();
  });

  it("names the origin dataset once it is found", () => {
    _setSources({
      isLoading: false,
      datasets: [{ id: DATASET_ID, name: "Kings line list" }],
    });
    render(<NewDictionaryFlowView originDatasetId={DATASET_ID} />);
    expect(
      screen.getByRole("heading", {
        name: "New dictionary from Kings line list",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ workspaceSlug: "demo" }),
      }),
    );
    expect(JSON.stringify(navigateMock.mock.calls[0])).toContain(DATASET_ID);
  });

  it("cancels to Data Sources when the origin dataset is not available", () => {
    _setSources({ isLoading: false, datasets: [] });
    render(<NewDictionaryFlowView originDatasetId={DATASET_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(JSON.stringify(navigateMock.mock.calls[0])).not.toContain(
      DATASET_ID,
    );
  });
});
