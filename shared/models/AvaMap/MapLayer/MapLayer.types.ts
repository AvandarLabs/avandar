import type {
  DisputedStatusRef,
  DisputedStatusValues,
} from "$/models/AvaMap/MapLayer/DisputedStatus.types.ts";
import type {
  AreaGeoBinding,
  GeoBinding,
} from "$/models/AvaMap/MapLayer/GeoBinding.types.ts";
import type {
  FillSymbology,
  LayerSymbology, // oxfmt-ignore
} from "$/models/AvaMap/MapLayer/LayerSymbology.types.ts";
import type {
  LegendConfig, // oxfmt-ignore
} from "$/models/AvaMap/MapLayer/LegendConfig.types.ts";
import type {
  AggregateOnlySensitivity,
  ExactSensitivity,
  JitterSensitivity,
} from "$/models/AvaMap/MapLayer/SensitivityPolicy.types.ts";
import type {
  QueryColumn, // oxfmt-ignore
} from "$/models/queries/QueryColumn/QueryColumn.ts";
import type {
  StructuredQuery, // oxfmt-ignore
} from "$/models/queries/StructuredQuery/StructuredQuery.ts";
import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";

type ModelType = "MapLayer";
type CurrentMapLayerVersion = 1;

/** Public type for map layer ID. */
export type MapLayerId = UUID<ModelType>;

/**
 * A link shown at the foot of a feature's popup, for clicking through to the
 * record the feature came from.
 *
 * `urlTemplate` carries `{columnName}` placeholders, filled from the clicked
 * feature's properties. A placeholder naming a column the popup did not
 * select stays literal rather than resolving to `undefined`, so a broken
 * template is visible instead of producing a plausible wrong URL.
 */
export type PopupLinkAction = { label: string; urlTemplate: string };

/**
 * Which columns a feature's popup shows. `"all"` shows every column the
 * layer's query returned.
 */
export type PopupConfig = {
  columnIds: readonly QueryColumn.Id[] | "all";
  action: PopupLinkAction | undefined;
};

/** Another layer whose polygons a layer's features must intersect. */
export type MapLayerSpatialFilter = { layerId: MapLayerId };

type MapLayerCommon = {
  id: MapLayerId;
  name: string;
  isVisible: boolean;

  /** The query producing this layer's rows. */
  source: StructuredQuery.Partial;

  popup: PopupConfig;
  legend: LegendConfig;

  /** Query column used to filter features by time, when set. */
  timeColumn: QueryColumn.Id | undefined;

  /** Whether features outside the map's AOI are excluded. */
  applyAoiFilter: boolean;

  /** Keeps only features that intersect another layer's output. */
  spatialFilter: MapLayerSpatialFilter | undefined;

  /** Column carrying disputed-boundary status, or unset when all settled. */
  disputedStatusColumn: DisputedStatusRef | undefined;

  /** Which source values mean disputed and which mean undetermined. */
  disputedStatusValues: DisputedStatusValues;

  /**
   * Whether points that share one location are fanned out around it when
   * drawn. Unset means the default: on for a dataset with location settings,
   * off otherwise. Only drawn positions move; stored values never do.
   */
  spreadsStackedPoints?: boolean;
};

type LayerProtectionAndRendering =
  | {
      sensitivity: ExactSensitivity | JitterSensitivity;
      geoBinding: GeoBinding | undefined;
      symbology: LayerSymbology;
    }
  | {
      sensitivity: AggregateOnlySensitivity;
      geoBinding: AreaGeoBinding | undefined;
      symbology: FillSymbology;
    };

/**
 * One layer of a map. The three axes are independent: `source` decides which
 * rows, `geoBinding` decides how those rows become geometry, and `symbology`
 * decides how that geometry is painted. `sensitivity` constrains `symbology`.
 */
export type StandardMapLayerRead = Model.Versioned<
  ModelType,
  CurrentMapLayerVersion,
  MapLayerCommon &
    Extract<
      LayerProtectionAndRendering,
      { sensitivity: ExactSensitivity | JitterSensitivity }
    >
>;

/** Public type for aggregate only map layer read. */
export type AggregateOnlyMapLayerRead = Model.Versioned<
  ModelType,
  CurrentMapLayerVersion,
  MapLayerCommon &
    Extract<
      LayerProtectionAndRendering,
      { sensitivity: AggregateOnlySensitivity }
    >
>;

/**
 * A map layer whose sensitivity structurally constrains its binding and paint.
 */
export type MapLayerRead = StandardMapLayerRead | AggregateOnlyMapLayerRead;
