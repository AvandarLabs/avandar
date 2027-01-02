/**
 * Mocks, setup and readers shared by the `DatasetLocationsSection` tests. The
 * section reads through real queries on one client. Only what they ask the
 * server and the query engine, the person's rights, and the window that the
 * buttons open are faked.
 */

import { notifications } from "@mantine/notifications";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { makeFoundLocationForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  DATASET_ID,
  setUpCountTest,
  tearDownCountTest,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, render, renderHook, screen, TestProviders } from "@/test-utils";
import { GEOCODING_BINDING_FIXTURE_IDS } from "@/test-utils/createGeocodingBindingFixture";
import { DatasetLocationsSection } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection";
import { useFindLocationsLauncher } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useFindLocationsLauncher";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactNode } from "react";

/** Who agreed to find locations, as the workspace's member list has them. */
export const SET_UP_BY = {
  /** The user the location settings record as having agreed. */
  userId: GEOCODING_BINDING_FIXTURE_IDS.consentedBy,
  /** The name the section shows for them. */
  displayName: "Sam Rivera",
  /** Their full name, which the section shows without a display name. */
  fullName: "Samuel Rivera",
};

/** The button that offers to locate the 37 addresses a count finds missing. */
export const FIND_BUTTON = {
  /** The button's accessible name. */
  name: "Find 37 new locations",
} as const;
/** The button that opens the address settings. */
export const SETTINGS_BUTTON = {
  /** The button's accessible name. */
  name: "Change settings",
} as const;
/** The button a test passes as the section's review action. */
export const REVIEW_BUTTON = {
  /** The button's accessible name. */
  name: "Review locations",
} as const;

/** What the mocked modules answer with. */
const { sectionMocks } = vi.hoisted(() => {
  return {
    sectionMocks: {
      canEdit: true,
      isPermissionLoading: false,
      isOnline: true,
      isDesktopHost: false,
      getMembers: vi.fn(),
      openModal: vi.fn(),
    },
  };
});

// The app's own hooks and cache keys around a faked answer, so that whatever
// outdates or keeps apart the real member list does the same to this one.
vi.mock("@/clients/WorkspaceClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  const client = {
    ...createServiceClient("WorkspaceClient"),
    getUsersForWorkspace: async (_params: {
      workspaceId: string;
      sessionGeneration?: number;
    }) => {
      return await sectionMocks.getMembers();
    },
  };
  return {
    WorkspaceClient: withQueryHooks(client, {
      queryFns: ["getUsersForWorkspace"],
    }),
  };
});

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return {
        canEdit: sectionMocks.canEdit,
        isLoading: sectionMocks.isPermissionLoading,
      };
    },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return sectionMocks.isOnline;
    },
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", async (importActual) => {
  return {
    ...(await importActual<object>()),
    isDesktopHost: () => {
      return sectionMocks.isDesktopHost;
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal",
  () => {
    return { openFindLocationsModal: sectionMocks.openModal };
  },
);

let harness: CatalogReadsTestHarness;

/** Found locations for a dataset: this many street matches and not found. */
export function makeRows(
  counts: Readonly<{
    found: number;
    notFound?: number;
    datasetId?: Dataset.Id;
  }>,
): GeocodedAddress.T[] {
  const { datasetId = DATASET_ID, found, notFound = 0 } = counts;
  return Array.from({ length: found + notFound }, (_, index) => {
    const isFound = index < found;
    return makeFoundLocationForTest({
      id: `5f6a7b8c-9d0e-4f1a-8b2c-${String(index).padStart(12, "0")}` as GeocodedAddress.Id,
      datasetId,
      workspaceId: WORKSPACE_ID,
      addressKey: `made-up address ${index}`,
      ...(isFound
        ? { precision: "street" }
        : {
            status: "not_found",
            latitude: undefined,
            longitude: undefined,
            precision: undefined,
            matchedLevel: undefined,
            confidence: undefined,
          }),
    });
  });
}

/** The section in the client of the test, for a first or a later render. */
function _makeSection(
  options: Readonly<{ datasetId?: Dataset.Id; reviewAction?: ReactNode }>,
) {
  return (
    <QueryClientProvider client={harness.queryClient}>
      <div data-testid="place">
        <DatasetLocationsSection
          datasetId={options.datasetId ?? DATASET_ID}
          reviewAction={options.reviewAction}
        />
      </div>
    </QueryClientProvider>
  );
}

/** Shows the section, and records every text it ever showed. */
export function renderSection(
  options: Readonly<{ reviewAction?: ReactNode }> = {},
): {
  shownTexts: string[];
  showDataset: (datasetId: Dataset.Id) => void;
} {
  const { rerender } = render(_makeSection(options));
  const place = screen.getByTestId("place");
  const shownTexts: string[] = [];
  new MutationObserver(() => {
    shownTexts.push(place.textContent);
  }).observe(place, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  return {
    shownTexts,
    showDataset: (datasetId) => {
      rerender(_makeSection({ ...options, datasetId }));
    },
  };
}

/** Shows the section with its review action, until all of it is known. */
export async function renderKnownSection(): Promise<
  ReturnType<typeof renderSection>
> {
  const view = renderSection({
    reviewAction: <button type="button">Review locations</button>,
  });
  await screen.findByRole("button", FIND_BUTTON);
  await screen.findByText(/Sam Rivera on/);
  expect(screen.getByText("3 addresses")).toBeInTheDocument();
  view.shownTexts.length = 0;
  return view;
}

/** Mounts only what the section's buttons open Find locations with. */
export function renderLauncher(): RenderHookResult<
  ReturnType<typeof useFindLocationsLauncher>,
  unknown
> {
  return renderHook(
    () => {
      return useFindLocationsLauncher({ datasetId: DATASET_ID });
    },
    {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
        return (
          <TestProviders>
            <QueryClientProvider client={harness.queryClient}>
              {children}
            </QueryClientProvider>
          </TestProviders>
        );
      },
    },
  );
}

/** Checks that the section, and with it every way to act on it, is gone. */
export function expectNoSection(): void {
  expect(screen.getByTestId("place")).toBeEmptyDOMElement();
}

/** Lets what the section imports and reads on a press finish. */
export async function settleModalImport(): Promise<void> {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

/**
 * Starts a signed-in session of an editor, for a dataset with two addresses
 * found, one not found, and 37 that were never looked up.
 */
export function setUpSectionTest(): CatalogReadsTestHarness {
  harness = setUpCountTest();
  harness.getFoundMock.mockResolvedValue(makeRows({ found: 2, notFound: 1 }));
  Object.assign(sectionMocks, {
    canEdit: true,
    isPermissionLoading: false,
    isOnline: true,
    isDesktopHost: false,
  });
  sectionMocks.getMembers.mockReset();
  sectionMocks.getMembers.mockResolvedValue([SET_UP_BY]);
  sectionMocks.openModal.mockReset();
  return harness;
}

/**
 * Closes the section before anything it reads is reset, and with it any error
 * message, which would otherwise show in the next test.
 */
export async function tearDownSectionTest(): Promise<void> {
  await tearDownCountTest();
  notifications.clean();
  onlineManager.setOnline(true);
}

export { sectionMocks };
