/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DisputedStatusRef as DisputedStatusRefType,
  DisputedStatus as DisputedStatusType,
  DisputedStatusValues as DisputedStatusValuesType,
} from "$/models/AvaMap/MapLayer/DisputedStatus.types.ts";
import type {
  AreaAggregationOutputId as AreaAggregationOutputIdType,
  AreaAggregation as AreaAggregationType,
  AreaGeoBinding as AreaGeoBindingType,
  BoundarySourceRef as BoundarySourceRefType,
  BufferDistanceUnit as BufferDistanceUnitType,
  BufferOfLayerBinding as BufferOfLayerBindingType,
  GeoBindingColumnNames as GeoBindingColumnNamesType,
  GeoBinding as GeoBindingType,
  GeometryEncoding as GeometryEncodingType,
  GeometryFamily as GeometryFamilyType,
  GeometrySimplification as GeometrySimplificationType,
  GridBinBinding as GridBinBindingType,
  PointBinding as PointBindingType,
} from "$/models/AvaMap/MapLayer/GeoBinding.types.ts";
import type {
  CategoryColor as CategoryColorType,
  ClassificationConfig as ClassificationConfigType,
  ClusterSymbology as ClusterSymbologyType,
  ColorSpec as ColorSpecType,
  FillSymbology as FillSymbologyType,
  HeatmapSymbology as HeatmapSymbologyType,
  LayerSymbology, // oxfmt-ignore
  LayerValueRef as LayerValueRefType,
  NormalizationConfig as NormalizationConfigType,
  StrokeSpec as StrokeSpecType,
} from "$/models/AvaMap/MapLayer/LayerSymbology.types.ts";
import type {
  LegendBreak as LegendBreakType,
  LegendConfig, // oxfmt-ignore
  LegendEntry as LegendEntryType,
  SizeLegendStop as SizeLegendStopType,
} from "$/models/AvaMap/MapLayer/LegendConfig.types.ts";
import type {
  AggregateOnlyMapLayerRead,
  MapLayerId,
  MapLayerRead,
  MapLayerSpatialFilter,
  PopupConfig,
  PopupLinkAction,
  StandardMapLayerRead,
} from "$/models/AvaMap/MapLayer/MapLayer.types.ts";
import type {
  SensitivityPolicy, // oxfmt-ignore
} from "$/models/AvaMap/MapLayer/SensitivityPolicy.types.ts";

export {
  BUFFER_DISTANCE_UNITS,
  GEOMETRY_ENCODINGS,
  GEOMETRY_FAMILIES,
  isGeometryEncoding,
  isGeometryFamily,
} from "$/models/AvaMap/MapLayer/GeoBinding.types.ts";
export {
  AUTOMATIC_CLASSIFICATION_METHODS,
  DEFAULT_MAX_CATEGORICAL_CLASSES,
  isAutomaticClassificationMethod,
  MAX_CATEGORICAL_CLASSES,
} from "$/models/AvaMap/MapLayer/LayerSymbology.types.ts";
export { LEGEND_ENTRY_TYPES } from "$/models/AvaMap/MapLayer/LegendConfig.types.ts";

/** Public model namespace for map layers, related types, and constructors. */
export {
  MapLayerModule as MapLayer, // oxfmt-ignore
} from "$/models/AvaMap/MapLayer/MapLayerModule/MapLayerModule.ts";

/** Map layer types for reading, styling, and querying workspace maps. */
export namespace MapLayer {
  /** Read representation of any layer in a workspace map. */
  export type T = MapLayerRead;
  /** Read representation of a layer with individually mapped features. */
  export type Standard = StandardMapLayerRead;
  /** Read representation of a layer served as aggregate data. */
  export type AggregateOnly = AggregateOnlyMapLayerRead;
  /** Stable identifier for a layer record. */
  export type Id = MapLayerId;
  /** Describes the data and geometry used to draw a layer. */
  export type GeoBinding = GeoBindingType;
  /** Maps the layer's geometry fields to source column names. */
  export type GeoBindingColumnNames = GeoBindingColumnNamesType;
  /** Binds data to area features, such as administrative boundaries. */
  export type AreaGeoBinding = AreaGeoBindingType;
  /** Binds records to point locations. */
  export type PointBinding = PointBindingType;
  /** Defines the grid used to bin layer features. */
  export type GridBinBinding = GridBinBindingType;
  /** Describes a buffer around another map layer. */
  export type BufferOfLayerBinding = BufferOfLayerBindingType;
  /** Reference to the boundary dataset providing area geometry. */
  export type BoundarySource = BoundarySourceRefType;
  /** Encoding used to read geometry values from a source column. */
  export type GeometryEncoding = GeometryEncodingType;
  /** Geometry family a layer can accept. */
  export type GeometryFamily = GeometryFamilyType;
  /** Settings for reducing rendered geometry detail. */
  export type GeometrySimplification = GeometrySimplificationType;
  /** Groups layer values into geographic areas. */
  export type AreaAggregation = AreaAggregationType;
  /** Identifies a computed column from an area aggregation. */
  export type AreaAggregationOutputId = AreaAggregationOutputIdType;
  /** Rendering settings for the map layer. */
  export type Symbology = LayerSymbology;
  /** Settings for drawing filled features. */
  export type FillSymbology = FillSymbologyType;
  /** Settings for grouping nearby features into clusters. */
  export type ClusterSymbology = ClusterSymbologyType;
  /** Settings for displaying feature density. */
  export type HeatmapSymbology = HeatmapSymbologyType;
  /** Color setting for a rendered map feature. */
  export type Color = ColorSpecType;
  /** One explicitly colored category in a categorical color spec. */
  export type CategoryColor = CategoryColorType;
  /** Stroke setting for feature outlines. */
  export type Stroke = StrokeSpecType;
  /** Selects the layer value used by a display setting. */
  export type LayerValue = LayerValueRefType;
  /** Settings for dividing layer values into classes. */
  export type Classification = ClassificationConfigType;
  /** Settings for normalizing a layer value against another value. */
  export type Normalization = NormalizationConfigType;
  /** Privacy policy attached to the layer's data. */
  export type Sensitivity = SensitivityPolicy;
  /** Configuration for the legend shown with a map layer. */
  export type Legend = LegendConfig;
  /** A boundary between classified legend ranges. */
  export type LegendBreak = LegendBreakType;
  /** One item displayed in a layer legend. */
  export type LegendEntry = LegendEntryType;
  /** One value and symbol size in a size legend. */
  export type SizeLegendStop = SizeLegendStopType;
  /** Controls what appears when a map feature is selected. */
  export type Popup = PopupConfig;
  /** A configured action link shown in a map layer popup. */
  export type PopupAction = PopupLinkAction;
  /** Where a layer's disputed-status values come from. */
  export type DisputedStatusRef = DisputedStatusRefType;
  /** Which source values mean disputed and which mean undetermined. */
  export type DisputedStatusValues = DisputedStatusValuesType;
  /** How one feature's boundary line is drawn. */
  export type DisputedStatus = DisputedStatusType;
  /** Another layer whose polygons this layer's features must intersect. */
  export type SpatialFilter = MapLayerSpatialFilter;
  /** A unit a buffer distance is typed and shown in. */
  export type BufferDistanceUnit = BufferDistanceUnitType;
}
