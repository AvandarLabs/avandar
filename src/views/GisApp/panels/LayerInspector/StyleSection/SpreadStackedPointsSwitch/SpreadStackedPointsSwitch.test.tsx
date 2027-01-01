/** Tests for what the spreading switch shows and records. */

import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  createLocatedSource,
  flushReads,
  getSourceId,
  makeSettings,
  saveLocationSettings,
} from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/__tests__/useLocatedDatasets.fixtures";
import { SpreadStackedPointsSwitch } from "@/views/GisApp/panels/LayerInspector/StyleSection/SpreadStackedPointsSwitch/SpreadStackedPointsSwitch";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { ReactNode } from "react";

vi.mock("@/hooks/workspaces/useCurrentWorkspace", async () => {
  const { LOCATED_WORKSPACE_ID } =
    await import("@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures");
  return {
    useCurrentWorkspace: () => {
      return { id: LOCATED_WORKSPACE_ID };
    },
  };
});

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

function _renderSwitch(
  options: Readonly<{
    layer: MapLayer.T;
    onLayerChange?: ReturnType<typeof vi.fn>;
  }>,
): void {
  render(
    <SpreadStackedPointsSwitch
      layer={options.layer}
      onLayerChange={options.onLayerChange ?? vi.fn()}
    />,
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={harness.queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
}

function _getSwitch(): HTMLElement {
  return screen.getByRole("switch", {
    name: /^Spread points that share a location/,
  });
}

/** Waits until the dataset's settings were asked for and have settled. */
async function _waitForLookup(): Promise<void> {
  await waitFor(() => {
    expect(harness.getBindingMock).toHaveBeenCalled();
  });
  await flushReads();
}

/** A layer whose dataset has saved location settings. */
function _createLocatedLayer(): MapLayer.T {
  const source = createLocatedSource();
  saveLocationSettings({ harness, sources: [source] });
  return source.layer;
}

describe("SpreadStackedPointsSwitch", () => {
  it("is on by default for a dataset with location settings", async () => {
    _renderSwitch({ layer: _createLocatedLayer() });

    await waitFor(() => {
      expect(_getSwitch()).toBeChecked();
    });
  });

  it("is off by default for a dataset without location settings", async () => {
    saveLocationSettings({ harness, sources: [] });
    _renderSwitch({ layer: createLocatedSource().layer });

    await _waitForLookup();

    expect(_getSwitch()).not.toBeChecked();
  });

  it("shows an author's choice not to spread over the default", async () => {
    _renderSwitch({
      layer: { ..._createLocatedLayer(), spreadsStackedPoints: false },
    });

    await _waitForLookup();

    expect(_getSwitch()).not.toBeChecked();
  });

  it.each([
    { choice: undefined, isChecked: false },
    { choice: true, isChecked: true },
  ])(
    "shows only the author's choice $choice while the settings are unverified",
    async ({ choice, isChecked }) => {
      harness.getBindingMock.mockReturnValue(
        createDeferred<DatasetGeocodingBinding.T>().promise,
      );
      _renderSwitch({
        layer: {
          ...createLocatedSource().layer,
          spreadsStackedPoints: choice,
        },
      });

      await _waitForLookup();

      expect((_getSwitch() as HTMLInputElement).checked).toBe(isChecked);
    },
  );

  it("turns off when access to the dataset is revoked", async () => {
    const layer = _createLocatedLayer();
    _renderSwitch({ layer });
    await waitFor(() => {
      expect(_getSwitch()).toBeChecked();
    });

    act(() => {
      LocationReadScope.revoke(getSourceId(layer));
    });

    expect(_getSwitch()).not.toBeChecked();
  });

  it("infers nothing from a retired lookup when the same user signs in again", async () => {
    const source = createLocatedSource();
    const retiredRead = createDeferred<DatasetGeocodingBinding.T>();
    const nextRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock
      .mockReturnValueOnce(retiredRead.promise)
      .mockReturnValueOnce(nextRead.promise);
    _renderSwitch({ layer: source.layer });
    await _waitForLookup();

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    });
    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
        sessionId: "next-session",
      });
    });
    retiredRead.resolve(
      makeSettings({
        layer: source.layer,
        matchColumnId: uuid<DatasetColumn.Id>(),
      }),
    );
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });
    await flushReads();
    expect(_getSwitch()).not.toBeChecked();

    nextRead.resolve(makeSettings(source));
    await waitFor(() => {
      expect(_getSwitch()).toBeChecked();
    });
  });

  it("records turning it off as the author's choice", async () => {
    const onLayerChange = vi.fn();
    const layer = _createLocatedLayer();
    _renderSwitch({ layer, onLayerChange });
    await waitFor(() => {
      expect(_getSwitch()).toBeChecked();
    });

    fireEvent.click(_getSwitch());

    const [update] = onLayerChange.mock.lastCall!;
    expect(update(layer).spreadsStackedPoints).toBe(false);
  });

  it("records turning it on as the author's choice", async () => {
    saveLocationSettings({ harness, sources: [] });
    const onLayerChange = vi.fn();
    const { layer } = createLocatedSource();
    _renderSwitch({ layer, onLayerChange });
    await _waitForLookup();
    expect(_getSwitch()).not.toBeChecked();

    fireEvent.click(_getSwitch());

    const [update] = onLayerChange.mock.lastCall!;
    expect(update(layer).spreadsStackedPoints).toBe(true);
  });
});
