type RenderedHit = GeoJSON.Feature & {
  layer: { id: string };
  source: string;
};

function _makeHit(
  options: Readonly<{
    layerId: string;
    geometry?: GeoJSON.Geometry;
    properties?: GeoJSON.GeoJsonProperties;
  }>,
): RenderedHit {
  const { layerId } = options;
  return {
    type: "Feature",
    geometry: options.geometry ?? {
      type: "Point",
      coordinates: [-73.9, 40.7],
    },
    properties: options.properties ?? {},
    layer: { id: layerId },
    source: `source-${layerId}`,
  };
}

function _makePoint({
  layerId,
  longitude,
}: Readonly<{ layerId: string; longitude: number }>): RenderedHit {
  return _makeHit({
    layerId,
    geometry: { type: "Point", coordinates: [longitude, 40.7] },
  });
}

/**
 * Rendered hits arranged by the map click tests to exercise individual
 * points, cluster bubbles, aggregate cells and shapes at the same pixel.
 */
export const StackedMapClickFixtures = {
  /** Creates a rendered hit with any test-specific geometry or properties. */
  makeHit: _makeHit,
  /** Point from the top map layer. */
  top: _makePoint({ layerId: "top", longitude: -73.9 }),
  /** Point from the second map layer. */
  second: _makePoint({ layerId: "second", longitude: -73.901 }),
  /** Point from the third map layer. */
  third: _makePoint({ layerId: "third", longitude: -73.902 }),
  /** Rendered multipoint geometry. */
  multi: _makeHit({
    layerId: "multi",
    geometry: {
      type: "MultiPoint",
      coordinates: [
        [-73.9, 40.7],
        [-73.91, 40.7],
      ],
    },
  }),
  /** Cluster bubble with multiple points. */
  bubble: _makeHit({
    layerId: "bubble",
    properties: {
      cluster: true,
      cluster_id: 42,
      point_count: 100,
      point_count_abbreviated: 100,
    },
  }),
  /** Aggregate cell with multiple rows. */
  cell: _makeHit({
    layerId: "cell",
    properties: { point_count: 5, point_count_abbreviated: "5" },
  }),
  /** Aggregate cell with one row. */
  singleRowCell: _makeHit({
    layerId: "single-cell",
    properties: { point_count: 1, point_count_abbreviated: "1" },
  }),
  /** Rendered polygon geometry. */
  polygon: _makeHit({
    layerId: "polygon",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    },
  }),
};
