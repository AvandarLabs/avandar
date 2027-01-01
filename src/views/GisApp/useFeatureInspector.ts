import { makeIdLookupMap } from "@avandar/utils";
import { useCallback, useMemo, useState } from "react";
import { match } from "ts-pattern";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { Dispatch, SetStateAction } from "react";

/** One layer's rows under a click, as handed over by the map click routing. */
export type PointGroup = {
  layerId: MapLayer.Id;
  /** The layer's data source when the rows were clicked. */
  dataSource: MapLayer.T["source"]["dataSource"];
  features: GeoJSON.Feature[];
};

/** The grouped tables the drawer shows when several points share a click. */
export type PointResults = {
  groups: Array<{
    layer: MapLayer.T;
    features: GeoJSON.Feature[];
    /** The group's current table page, counting from 1. */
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

type InspectorSelection =
  | { type: "closed" }
  | { type: "direct"; feature: GeoJSON.Feature }
  | { type: "cluster"; cluster: ClusterSelection; detail?: GeoJSON.Feature }
  | {
      type: "points";
      /** `page` counts from 1. */
      groups: Array<PointGroup & { page: number }>;
      detail?: { layerId: MapLayer.Id; feature: GeoJSON.Feature };
    };

type SetSelection = Dispatch<SetStateAction<InspectorSelection>>;

const CLOSED_SELECTION: InspectorSelection = { type: "closed" };

function _getSelectedFeature(
  selection: InspectorSelection,
): GeoJSON.Feature | undefined {
  return match(selection)
    .with({ type: "closed" }, () => {
      return undefined;
    })
    .with({ type: "direct" }, ({ feature }) => {
      return feature;
    })
    .with({ type: "cluster" }, ({ detail }) => {
      return detail;
    })
    .with({ type: "points" }, ({ detail }) => {
      return detail?.feature;
    })
    .exhaustive();
}

/**
 * Pairs each group with its owner's current settings, leaving out any group
 * whose owner is no longer a layer or now reads another data source.
 */
function _getOwnedGroups(
  options: Readonly<{
    groups: ReadonlyArray<Readonly<PointGroup & { page: number }>>;
    layersById: ReadonlyMap<MapLayer.Id, MapLayer.T>;
  }>,
): PointResults["groups"] {
  return options.groups.flatMap(({ layerId, dataSource, features, page }) => {
    const layer = options.layersById.get(layerId);
    const source = layer?.source.dataSource;
    const isOwner =
      source?.__type === dataSource?.__type && source?.id === dataSource?.id;
    return layer && isOwner ? [{ layer, features, page }] : [];
  });
}

/** The page and row actions of the grouped tables. */
function usePointActions(
  setSelection: SetSelection,
): Pick<PointResults, "onPageChange" | "onView"> {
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

  return { onPageChange, onView };
}

/** Resolves the grouped selection against the layers' current settings. */
function usePointResults(
  options: Readonly<{
    layers: readonly MapLayer.T[];
    selection: InspectorSelection;
    setSelection: SetSelection;
  }>,
): Pick<FeatureInspectorState, "pointResults" | "pointDetailLayer"> {
  const { layers, selection, setSelection } = options;
  const actions = usePointActions(setSelection);
  const layersById = useMemo(() => {
    return makeIdLookupMap(layers);
  }, [layers]);
  const closed = { pointResults: undefined, pointDetailLayer: undefined };

  if (selection.type !== "points") {
    return closed;
  }
  const groups = _getOwnedGroups({ groups: selection.groups, layersById });
  // Rows are never shown under another layer's settings, so losing any owner
  // discards the whole click. Clearing the state, not just hiding it, keeps a
  // restored layer from bringing the old results back.
  if (groups.length !== selection.groups.length) {
    setSelection(CLOSED_SELECTION);
    return closed;
  }
  return {
    pointResults: { groups, ...actions },
    pointDetailLayer: selection.detail
      ? layersById.get(selection.detail.layerId)
      : undefined,
  };
}

/** The actions that replace the drawer's selection with a new click. */
function useOpenActions(
  setSelection: SetSelection,
): Pick<
  FeatureInspectorState,
  "onFeatureClick" | "onClusterClick" | "onPointGroupsClick"
> {
  const onFeatureClick = useCallback(
    (feature: GeoJSON.Feature) => {
      setSelection({ type: "direct", feature });
    },
    [setSelection],
  );

  const onClusterClick = useCallback(
    (cluster: ClusterSelection) => {
      setSelection({ type: "cluster", cluster });
    },
    [setSelection],
  );

  const onPointGroupsClick = useCallback(
    (groups: readonly PointGroup[]) => {
      setSelection({
        type: "points",
        groups: groups.map((group) => {
          return { ...group, page: 1 };
        }),
      });
    },
    [setSelection],
  );

  return { onFeatureClick, onClusterClick, onPointGroupsClick };
}

/** The actions that move within, or close, the drawer's selection. */
function useNavigationActions(
  setSelection: SetSelection,
): Pick<
  FeatureInspectorState,
  "onRowClick" | "onBackToTable" | "closeInspector"
> {
  const onRowClick = useCallback(
    (feature: GeoJSON.Feature) => {
      setSelection((current) => {
        return current.type === "cluster"
          ? { ...current, detail: feature }
          : current;
      });
    },
    [setSelection],
  );

  const onBackToTable = useCallback(() => {
    setSelection((current) => {
      return current.type === "cluster" || current.type === "points"
        ? { ...current, detail: undefined }
        : CLOSED_SELECTION;
    });
  }, [setSelection]);

  const closeInspector = useCallback(() => {
    setSelection(CLOSED_SELECTION);
  }, [setSelection]);

  return { onRowClick, onBackToTable, closeInspector };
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
  const pointState = usePointResults({ layers, selection, setSelection });
  const openActions = useOpenActions(setSelection);
  const navigationActions = useNavigationActions(setSelection);

  return {
    selectedFeature: _getSelectedFeature(selection),
    selectedCluster:
      selection.type === "cluster" ? selection.cluster : undefined,
    ...pointState,
    isInspectorOpen: selection.type !== "closed",
    ...openActions,
    ...navigationActions,
  };
}
