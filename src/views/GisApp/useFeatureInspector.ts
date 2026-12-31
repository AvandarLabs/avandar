import { useCallback, useMemo, useState } from "react";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";

/** One layer's rows under a click, as handed over by the map click routing. */
export type PointGroup = {
  layerId: MapLayer.Id;
  features: readonly GeoJSON.Feature[];
};

/** The grouped tables the drawer shows when several points share a click. */
export type PointResults = {
  groups: ReadonlyArray<{
    layer: MapLayer.T;
    features: readonly GeoJSON.Feature[];
    page: number;
  }>;
  onPageChange: (
    options: Readonly<{ layerId: MapLayer.Id; page: number }>,
  ) => void;
  onView: (
    options: Readonly<{ layerId: MapLayer.Id; feature: GeoJSON.Feature }>,
  ) => void;
};

type FeatureInspectorState = {
  selectedFeature: GeoJSON.Feature | undefined;
  selectedCluster: ClusterSelection | undefined;
  pointResults: PointResults | undefined;
  /** The layer owning the feature opened from the grouped tables. */
  pointDetailLayer: MapLayer.T | undefined;
  isInspectorOpen: boolean;
  onFeatureClick: (feature: GeoJSON.Feature) => void;
  onClusterClick: (cluster: ClusterSelection) => void;
  onPointGroupsClick: (groups: readonly PointGroup[]) => void;
  onRowClick: (feature: GeoJSON.Feature) => void;
  onBackToTable: () => void;
  closeInspector: () => void;
};

type PointsSelection = {
  type: "points";
  groups: ReadonlyArray<PointGroup & { page: number }>;
  detail?: { layerId: MapLayer.Id; feature: GeoJSON.Feature };
};

type InspectorSelection =
  | { type: "closed" }
  | { type: "direct"; feature: GeoJSON.Feature }
  | { type: "cluster"; cluster: ClusterSelection; detail?: GeoJSON.Feature }
  | PointsSelection;

const CLOSED_SELECTION: InspectorSelection = { type: "closed" };

function _getSelectedFeature(
  selection: InspectorSelection,
): GeoJSON.Feature | undefined {
  switch (selection.type) {
    case "closed":
      return undefined;
    case "direct":
      return selection.feature;
    case "cluster":
      return selection.detail;
    case "points":
      return selection.detail?.feature;
  }
}

/** Builds the grouped selection's state and the actions that move within it. */
function _usePointResults(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    selection: InspectorSelection;
    setSelection: (
      update: (current: InspectorSelection) => InspectorSelection,
    ) => void;
  }>,
): Pick<FeatureInspectorState, "pointResults" | "pointDetailLayer"> {
  const { layers, selection, setSelection } = options;
  const layersById = useMemo(() => {
    return new Map(
      layers.map((layer) => {
        return [layer.id, layer];
      }),
    );
  }, [layers]);

  const onPageChange = useCallback<PointResults["onPageChange"]>(
    ({ layerId, page }) => {
      setSelection((current) => {
        if (current.type !== "points") {
          return current;
        }
        const groups = current.groups.map((group) => {
          return group.layerId === layerId ? { ...group, page } : group;
        });
        return { ...current, groups };
      });
    },
    [setSelection],
  );

  const onView = useCallback<PointResults["onView"]>(
    (detail) => {
      setSelection((current) => {
        return current.type === "points" ? { ...current, detail } : current;
      });
    },
    [setSelection],
  );

  if (selection.type !== "points") {
    return { pointResults: undefined, pointDetailLayer: undefined };
  }
  const groups = selection.groups.flatMap(({ layerId, features, page }) => {
    const layer = layersById.get(layerId);
    return layer ? [{ layer, features, page }] : [];
  });
  // Rows are never shown under another layer's settings, so losing any owner
  // discards the whole click. Clearing the state, not just hiding it, keeps a
  // restored layer from bringing the old results back.
  if (groups.length !== selection.groups.length) {
    setSelection(() => {
      return CLOSED_SELECTION;
    });
    return { pointResults: undefined, pointDetailLayer: undefined };
  }
  return {
    pointResults: { groups, onPageChange, onView },
    pointDetailLayer:
      selection.detail ? layersById.get(selection.detail.layerId) : undefined,
  };
}

/**
 * Holds the drawer's open state and whether it shows a single feature, a
 * cluster's feature table, or the grouped tables of points sharing a click.
 * The GIS app shell uses it to drive the feature drawer.
 *
 * A cluster or grouped selection is kept while a feature drilled into from
 * its table is shown, so `onBackToTable` returns to that table. A feature
 * clicked directly replaces both, so no back control appears for it.
 * `layers` supplies the current settings of each grouped row's owner.
 */
export function useFeatureInspector(
  layers: readonly MapLayer.T[],
): FeatureInspectorState {
  const [selection, setSelection] =
    useState<InspectorSelection>(CLOSED_SELECTION);
  const pointState = _usePointResults({ layers, selection, setSelection });

  const onFeatureClick = useCallback((feature: GeoJSON.Feature) => {
    setSelection({ type: "direct", feature });
  }, []);

  const onClusterClick = useCallback((cluster: ClusterSelection) => {
    setSelection({ type: "cluster", cluster });
  }, []);

  const onPointGroupsClick = useCallback((groups: readonly PointGroup[]) => {
    setSelection({
      type: "points",
      groups: groups.map((group) => {
        return { ...group, page: 1 };
      }),
    });
  }, []);

  const onRowClick = useCallback((feature: GeoJSON.Feature) => {
    setSelection((current) => {
      return current.type === "cluster" ?
          { ...current, detail: feature }
        : current;
    });
  }, []);

  const onBackToTable = useCallback(() => {
    setSelection((current) => {
      return current.type === "cluster" || current.type === "points" ?
          { ...current, detail: undefined }
        : CLOSED_SELECTION;
    });
  }, []);

  const closeInspector = useCallback(() => {
    setSelection(CLOSED_SELECTION);
  }, []);

  return {
    selectedFeature: _getSelectedFeature(selection),
    selectedCluster:
      selection.type === "cluster" ? selection.cluster : undefined,
    ...pointState,
    isInspectorOpen: selection.type !== "closed",
    onFeatureClick,
    onClusterClick,
    onPointGroupsClick,
    onRowClick,
    onBackToTable,
    closeInspector,
  };
}
