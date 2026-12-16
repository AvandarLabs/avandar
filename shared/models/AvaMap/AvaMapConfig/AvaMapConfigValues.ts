/** Runtime values shared by map configuration types and validation. */
export const AvaMapConfigValues = {
  /** Basemap style keys exposed by `AvaMapConfigValues`. */
  basemapStyleKeys: [
    "avandar",
    "positron",
    "bright",
    "liberty",
    "dark",
    "fiord",
  ] as const,
  /** Custom basemap kinds exposed by `AvaMapConfigValues`. */
  customBasemapKinds: ["xyz", "wms", "wmts"] as const,
  /** Annotation kinds exposed by `AvaMapConfigValues`. */
  annotationKinds: ["text", "arrow", "freehand", "area"] as const,
  /** Export papers exposed by `AvaMapConfigValues`. */
  exportPapers: ["a4", "letter"] as const,
  /** Export orientations exposed by `AvaMapConfigValues`. */
  exportOrientations: ["landscape", "portrait"] as const,
  /** Export feature list sort directions exposed by `AvaMapConfigValues`. */
  exportFeatureListSortDirections: ["asc", "desc"] as const,
  /** Export feature list default max rows exposed by `AvaMapConfigValues`. */
  exportFeatureListDefaultMaxRows: 200,
  /** Export feature list max rows exposed by `AvaMapConfigValues`. */
  exportFeatureListMaxRows: 1000,
};
