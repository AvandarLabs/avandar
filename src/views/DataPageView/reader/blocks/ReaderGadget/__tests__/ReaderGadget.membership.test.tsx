/** Tests late workspace membership results in the live Reader map. */
import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { act, screen, waitFor } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DRAWING,
  LAYERS,
  WORKSPACE_ID,
  makeDefinition,
  makeQueryClient,
  makeReader,
  mockWithRealMapRendering,
  moveMapAndOpenDetails,
  renderWithQueries,
  serveDefinitions,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { User } from "$/models/User/User";

function _expectDrawnLayers(): void {
  const { sources } = mock.canvas.mock.lastCall![0].spec;
  const featureCounts = LAYERS.map(({ id }) => {
    return sources[MapLayerIds.toSourceId(id)]?.data.features.length;
  });
  expect(featureCounts).toEqual([1, 1]);
}

it.for(["active", "replaced"] as const)(
  "Account mismatch in the %s scope. A reader's map is drawn only after every dataset in it has been checked.",
  async (grant, { onTestFinished }) => {
    await mockWithRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const client = makeQueryClient();
    const openingAccount = uuid<User.Id>();
    const otherAccount = uuid<User.Id>();
    const membership = Promise.withResolvers<User.Id>();
    const siblingMembership = Promise.withResolvers<User.Id>();
    onTestFinished(() => {
      membership.resolve(otherAccount);
      siblingMembership.resolve(openingAccount);
      client.clear();
      AvaQueryClient.clear();
      QueryableRelationColumns.clear();
    });
    mock.user = { id: openingAccount };
    mock.getMember.mockResolvedValue(openingAccount);
    const datasets = DATASETS.map((dataset) => {
      return {
        ...dataset,
        workspaceId: WORKSPACE_ID,
        sourceType: "virtual" as const,
      };
    });
    mock.getDatasets.mockResolvedValue(datasets);
    serveDefinitions(
      datasets.map(({ id }) => {
        return makeDefinition({
          datasetId: id,
          rawSql: "SELECT 41 AS lat, -73 AS lon",
        });
      }),
    );
    mock.getTableNames.mockResolvedValue([]);
    mock.runQuery.mockImplementation(WorkspaceQuerySession.runQuery);
    const pointQuery = vi.fn();
    mockPointLayerQueries({
      runSpatialQueryMock: pointQuery,
      mappableRowCount: 1,
      dataRows: [{ lat: 41, lon: -73 }],
    });
    mock.runRawQuery.mockImplementation(
      async (rawSql: string, options: { returnType?: string }) => {
        return options.returnType === "parquet"
          ? new Blob([rawSql])
          : pointQuery({ rawSql });
      },
    );
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
      client,
    });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    const moved = moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      _expectDrawnLayers();
    });

    mock.runQuery.mockClear();
    mock.getMember
      .mockReturnValueOnce(membership.promise)
      .mockReturnValueOnce(siblingMembership.promise);
    act(() => {
      mock.canvas.mock.lastCall![0].onViewChange?.({ ...moved, zoom: 14 });
    });
    await waitFor(() => {
      expect(mock.runQuery).toHaveBeenCalledTimes(2);
    });
    const [deniedQuery, siblingQuery] = mock.runQuery.mock.calls;
    const previousSnapshot = deniedQuery![0].virtualDatasetSnapshot;
    const [deniedResult, siblingResult] = mock.runQuery.mock.results;
    const settled = Promise.allSettled([
      deniedResult!.value,
      siblingResult!.value,
    ]);

    if (grant === "replaced") {
      await act(async () => {
        await client.invalidateQueries({
          queryKey: VirtualDatasetClient.QueryKeys.getAll(
            where("workspace_id", "eq", WORKSPACE_ID),
          ),
        });
      });
      await waitFor(() => {
        expect(client.isFetching()).toBe(0);
        expect(
          mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot.grantId,
        ).not.toBe(previousSnapshot.grantId);
      });
    }

    await act(async () => {
      membership.resolve(otherAccount);
    });

    if (grant === "active") {
      await screen.findByRole("region", { name: "Not available" });
      expect(container).not.toHaveTextContent(AUTHOR_TITLE);
      expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
      expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    } else {
      expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
      expect(screen.getByRole("region", DRAWING)).toBeVisible();
      expect(screen.getByText("Clinic A")).toBeVisible();
      _expectDrawnLayers();
      const currentSnapshot =
        mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot;
      expect(currentSnapshot.revocation.signal.aborted).toBe(false);
    }
    expect(previousSnapshot.revocation.signal.aborted).toBe(true);
    expect(siblingQuery![0].signal.aborted).toBe(true);
    await act(async () => {
      siblingMembership.resolve(openingAccount);
    });
    const [denial, sibling] = await settled;
    expect(denial).toMatchObject({
      status: "rejected",
      reason: expect.any(WorkspaceMembershipDeniedError),
    });
    expect(sibling.status).toBe("rejected");
  },
);

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
