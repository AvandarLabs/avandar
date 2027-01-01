/**
 * Tests for how `useLocatedDatasets` drops settings when the session, the
 * access, or the connection they were read under ends, and reads them anew.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, waitFor } from "@/test-utils";
import {
  createLocatedSource,
  flushReads,
  getSourceId,
  makeSettings,
  makeSettingsQuery,
  renderLocatedDatasets,
  saveLocationSettings,
} from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/__tests__/useLocatedDatasets.fixtures";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

function _signOut(): void {
  LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
}

function _signInAgain(): void {
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
    sessionId: "next-session",
  });
}

describe("useLocatedDatasets retired access", () => {
  it("drops only the dataset whose access is revoked", async () => {
    const revoked = createLocatedSource();
    const kept = createLocatedSource();
    saveLocationSettings({ harness, sources: [revoked, kept] });
    const { result } = renderLocatedDatasets({
      harness,
      layers: [revoked.layer, kept.layer],
    });
    await waitFor(() => {
      expect(result.current.size).toBe(2);
    });

    act(() => {
      LocationReadScope.revoke(getSourceId(revoked.layer));
    });

    expect(Array.from(result.current.keys())).toEqual([
      getSourceId(kept.layer),
    ]);
  });

  it.each([
    [
      "the workspace is revoked",
      () => {
        LocationReadScope.revokeWorkspace(LOCATED_WORKSPACE_ID);
      },
    ],
    [
      "the session is revoked",
      () => {
        LocationReadScope.revoke();
      },
    ],
    ["the user signs out", _signOut],
  ])("drops every dataset at once when %s", async (_condition, retire) => {
    const source = createLocatedSource();
    const { layer } = source;
    saveLocationSettings({ harness, sources: [source] });
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });

    act(retire);

    expect(result.current.size).toBe(0);
  });

  it("drops a dataset at once when another user signs in, until their own read verifies it", async () => {
    const source = createLocatedSource();
    const { layer, matchColumnId } = source;
    saveLocationSettings({ harness, sources: [source] });
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });
    const nextRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValue(nextRead.promise);
    const nextUserId = uuid<User.Id>();
    harness.assertMembershipMock.mockResolvedValue(nextUserId);

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", nextUserId, {
        sessionId: "other-session",
      });
    });

    expect(result.current.size).toBe(0);
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });
    await flushReads();
    expect(result.current.size).toBe(0);
    nextRead.resolve(makeSettings(source));
    await waitFor(() => {
      expect(result.current.get(getSourceId(layer))).toBe(matchColumnId);
    });
  });

  it("drops a dataset when a later read is denied", async () => {
    const source = createLocatedSource();
    const { layer } = source;
    saveLocationSettings({ harness, sources: [source] });
    const datasetId = getSourceId(layer);
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });
    harness.assertRelationsMock.mockRejectedValue(
      new WorkspaceRelationsDeniedError({
        workspaceId: LOCATED_WORKSPACE_ID,
        deniedDatasetIds: [datasetId],
      }),
    );

    await act(async () => {
      await harness.queryClient.refetchQueries({
        queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
          datasetId,
        }),
      });
    });

    expect(result.current.size).toBe(0);
  });

  it("requires a new proof when a retired read still holds its settings", async () => {
    const source = createLocatedSource();
    const { layer } = source;
    const proof = { isCurrent: true };
    const settings = makeSettings(source);
    const queryKey = ["retired-settings", getSourceId(layer)];
    vi.spyOn(CatalogReads, "getGeocodingBindingQuery").mockReturnValue(
      makeSettingsQuery({
        queryKey,
        queryFn: async () => {
          return settings;
        },
        select: (data) => {
          return proof.isCurrent ? data : undefined;
        },
      }),
    );
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });

    act(() => {
      proof.isCurrent = false;
      LocationReadScope.revoke(getSourceId(layer));
    });

    expect(harness.queryClient.getQueryData(queryKey)).toBe(settings);
    expect(result.current.size).toBe(0);
  });

  it("finds a dataset after reconnecting only once a new read verifies it", async () => {
    const source = createLocatedSource();
    const { layer, matchColumnId } = source;
    saveLocationSettings({ harness, sources: [source] });
    const network = { isOnline: false };
    CatalogReads.setDependenciesForTest({
      isOnline: () => {
        return network.isOnline;
      },
    });
    harness.getBindingMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    });
    await flushReads();
    expect(result.current.size).toBe(0);
    const reconnectRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValue(reconnectRead.promise);

    act(() => {
      network.isOnline = true;
      LocationReadScope.onReconnect();
    });

    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });
    expect(result.current.size).toBe(0);
    reconnectRead.resolve(makeSettings(source));
    await waitFor(() => {
      expect(result.current.get(getSourceId(layer))).toBe(matchColumnId);
    });
  });

  it("withholds a verified dataset while reconnecting checks it again", async () => {
    const source = createLocatedSource();
    const { layer, matchColumnId } = source;
    saveLocationSettings({ harness, sources: [source] });
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });
    const reconnectRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValue(reconnectRead.promise);

    act(() => {
      LocationReadScope.onReconnect();
    });

    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });
    await flushReads();
    expect(result.current.size).toBe(0);
    reconnectRead.resolve(makeSettings(source));
    await waitFor(() => {
      expect(result.current.get(getSourceId(layer))).toBe(matchColumnId);
    });
  });

  it.each([
    [
      "after a render",
      () => {
        act(_signOut);
        act(_signInAgain);
      },
    ],
    [
      "before any render",
      () => {
        act(() => {
          _signOut();
          _signInAgain();
        });
      },
    ],
  ])(
    "ignores the lookup of a retired owner who signs in again %s",
    async (_timing, signOutAndBackIn) => {
      const layer = createQueryableLayer();
      const retiredRead = createDeferred<DatasetGeocodingBinding.T>();
      const nextRead = createDeferred<DatasetGeocodingBinding.T>();
      const nextMatchColumnId = uuid<DatasetColumn.Id>();
      harness.getBindingMock
        .mockReturnValueOnce(retiredRead.promise)
        .mockReturnValueOnce(nextRead.promise);
      const { result } = renderLocatedDatasets({ harness, layers: [layer] });
      await waitFor(() => {
        expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
      });

      signOutAndBackIn();
      retiredRead.resolve(
        makeSettings({ layer, matchColumnId: uuid<DatasetColumn.Id>() }),
      );
      await waitFor(() => {
        expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
      });
      await flushReads();
      expect(result.current.size).toBe(0);

      nextRead.resolve(
        makeSettings({ layer, matchColumnId: nextMatchColumnId }),
      );
      await waitFor(() => {
        expect(result.current.get(getSourceId(layer))).toBe(
          nextMatchColumnId,
        );
      });
    },
  );
});
