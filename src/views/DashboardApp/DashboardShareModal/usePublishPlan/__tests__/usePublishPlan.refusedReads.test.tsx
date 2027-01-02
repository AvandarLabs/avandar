import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  loadPublishDatasetInputs,
  loadPublishMapInputs,
  loadPublishWorkspaceMetadata,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createTestDashboard } from "../../useDashboardPublishingControl/__tests__/useDashboardPublishingControl.testFixtures";
import { usePublishChartInputs } from "../usePublishChartInputs";
import { usePublishMapInputs } from "../usePublishMapInputs";
import { usePublishWorkspaceMetadata } from "../usePublishWorkspaceMetadata";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import type { ReactNode } from "react";

vi.mock(
  "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers",
  () => {
    return {
      loadPublishDatasetInputs: vi.fn(),
      loadPublishMapInputs: vi.fn(),
      loadPublishWorkspaceMetadata: vi.fn(),
    };
  },
);

const DASHBOARD = {
  ...createTestDashboard("draft"),
  workspaceId: LOCATED_WORKSPACE_ID,
};
const METADATA = createPartialDoubleForTest<WorkspaceMapQueryMetadata>({
  datasets: [],
});

const PREVIEW_READS = [
  {
    preview: "the workspace's lists",
    load: loadPublishWorkspaceMetadata,
    useRead: () => {
      usePublishWorkspaceMetadata({
        dashboard: DASHBOARD,
        targetVisibility: "public",
        enabled: true,
      });
    },
  },
  {
    preview: "what the charts read",
    load: loadPublishDatasetInputs,
    useRead: () => {
      usePublishChartInputs({
        dashboard: DASHBOARD,
        needsChartInputs: true,
        metadata: METADATA,
        metadataVersion: 1,
        isCheckingMetadata: false,
      });
    },
  },
  {
    preview: "what the maps read",
    load: loadPublishMapInputs,
    useRead: () => {
      usePublishMapInputs({
        dashboard: DASHBOARD,
        chartDatasetIds: [],
        settings: undefined,
        savedSettings: undefined,
        areMapsNeeded: true,
        metadata: METADATA,
        metadataVersion: 1,
        isCheckingMetadata: false,
        failedMetadata: false,
        needsChartInputs: false,
      });
    },
  },
] as const;

function QueryProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(() => {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  LocationReadScope.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  LocationReadScope.resetForTest();
});

describe("a publish preview read refused by the server", () => {
  it.each(
    PREVIEW_READS.flatMap((previewCase) => {
      return [401, 403].map((status) => {
        return { ...previewCase, status };
      });
    }),
  )(
    "ends location access when $status answers $preview",
    async ({ load, useRead, status }) => {
      const ticket = LocationReadScope.capture({
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
      });
      vi.mocked(load).mockRejectedValue(
        Object.assign(new Error("refused"), { status }),
      );

      renderHook(useRead, { wrapper: QueryProvider });

      await waitFor(() => {
        expect(LocationReadScope.isCurrent(ticket)).toBe(false);
      });
    },
  );
});
