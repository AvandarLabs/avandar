import { Menu } from "@mantine/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  ACTIONS_MENU_TEST_DATASET,
  ACTIONS_MENU_TEST_VIRTUAL_DATASET,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { FindLocationsMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/FindLocationsMenuItem/FindLocationsMenuItem";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const ENTRY = { name: /^Find locations from addresses/ } as const;

const mocks = vi.hoisted(() => {
  return {
    canEdit: true,
    isOnline: true,
    isDesktopHost: false,
    openModal: vi.fn(),
    notifyError: vi.fn(),
  };
});

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return { canEdit: mocks.canEdit, isLoading: false };
    },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return mocks.isOnline;
    },
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", async (importActual) => {
  return {
    ...(await importActual<object>()),
    isDesktopHost: () => {
      return mocks.isDesktopHost;
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyError };
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal",
  () => {
    return { openFindLocationsModal: mocks.openModal };
  },
);

function _renderEntry(dataset: Dataset.T) {
  const onRunStarted = vi.fn();
  render(
    <Menu opened>
      <Menu.Target>
        <button type="button">Dataset actions</button>
      </Menu.Target>
      <Menu.Dropdown>
        <FindLocationsMenuItem dataset={dataset} onRunStarted={onRunStarted} />
      </Menu.Dropdown>
    </Menu>,
  );
  return { onRunStarted };
}

beforeEach(() => {
  mocks.canEdit = true;
  mocks.isOnline = true;
  mocks.isDesktopHost = false;
  mocks.openModal.mockReset();
  mocks.notifyError.mockReset();
});

describe("FindLocationsMenuItem", () => {
  it("opens Find locations for someone who can edit the dataset", async () => {
    const { onRunStarted } = _renderEntry(ACTIONS_MENU_TEST_DATASET);

    fireEvent.click(await screen.findByRole("menuitem", ENTRY));

    await waitFor(() => {
      expect(mocks.openModal).toHaveBeenCalledExactlyOnceWith({
        datasetId: ACTIONS_MENU_TEST_DATASET.id,
        onRunStarted,
      });
    });
  });

  it("says so when Find locations cannot be opened", async () => {
    mocks.openModal.mockImplementation(() => {
      throw new Error("Made-up load failure");
    });
    _renderEntry(ACTIONS_MENU_TEST_DATASET);

    fireEvent.click(await screen.findByRole("menuitem", ENTRY));

    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: "Find locations could not open",
          message:
            "Check your internet connection, then try again. If it keeps failing, reload the page.",
        }),
      );
    });
  });

  it.each([
    {
      reason: "the connection is missing",
      isOnline: false,
      dataset: ACTIONS_MENU_TEST_DATASET,
      text: "Finding locations needs an internet connection.",
    },
    {
      reason: "the dataset is built from other data",
      isOnline: true,
      dataset: ACTIONS_MENU_TEST_VIRTUAL_DATASET,
      text: /is built from other data/,
    },
  ])(
    "is disabled and explains itself when $reason",
    async ({ isOnline, dataset, text }) => {
      mocks.isOnline = isOnline;
      _renderEntry(dataset);
      const entry = await screen.findByRole("menuitem", ENTRY);

      fireEvent.click(entry);

      expect(entry).toHaveAttribute("aria-disabled", "true");
      expect(entry).toHaveTextContent(text);
      expect(mocks.openModal).not.toHaveBeenCalled();
    },
  );

  it.each([
    { where: "someone who cannot edit the dataset", canEdit: false },
    { where: "the desktop app", isDesktopHost: true },
  ])("is not offered in the menu of $where", (state) => {
    Object.assign(mocks, state);
    _renderEntry(ACTIONS_MENU_TEST_DATASET);

    expect(screen.queryByRole("menuitem", ENTRY)).not.toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });
});
