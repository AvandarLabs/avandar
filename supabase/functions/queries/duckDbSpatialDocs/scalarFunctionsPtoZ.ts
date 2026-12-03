/** DuckDB Spatial scalar functions (ST_Polygon2DFromWKB to ST_ZMin). */
export const DUCKDB_SPATIAL_SCALAR_P_TO_Z = `### ST_Polygon2DFromWKB

#### Signature

\`\`\`sql
GEOMETRY ST_Polygon2DFromWKB (polygon POLYGON_2D)
\`\`\`

Deserialize a POLYGON_2D from a WKB encoded blob

### ST_Polygonize

#### Signature

\`\`\`sql
GEOMETRY ST_Polygonize (geometries GEOMETRY[])
\`\`\`

Returns a polygonized representation of the input geometries

### ST_QuadKey

#### Signatures

\`\`\`sql
VARCHAR ST_QuadKey (longitude DOUBLE, latitude DOUBLE, level INTEGER)
VARCHAR ST_QuadKey (point GEOMETRY, level INTEGER)
\`\`\`

Compute the [quadkey](https://learn.microsoft.com/en-us/bingmaps/articles/bing-maps-tile-system) for a given lon/lat point at a given level.

### ST_ReducePrecision

#### Signature

\`\`\`sql
GEOMETRY ST_ReducePrecision (geom GEOMETRY, precision DOUBLE)
\`\`\`

Returns the geometry with all vertices reduced to the given precision

### ST_RemoveRepeatedPoints

#### Signatures

\`\`\`sql
LINESTRING_2D ST_RemoveRepeatedPoints (line LINESTRING_2D)
LINESTRING_2D ST_RemoveRepeatedPoints (line LINESTRING_2D, tolerance DOUBLE)
GEOMETRY ST_RemoveRepeatedPoints (geom GEOMETRY)
GEOMETRY ST_RemoveRepeatedPoints (geom GEOMETRY, tolerance DOUBLE)
\`\`\`

Remove repeated points from a LINESTRING.

### ST_Reverse

#### Signature

\`\`\`sql
GEOMETRY ST_Reverse (geom GEOMETRY)
\`\`\`

Returns the geometry with the order of its vertices reversed

### ST_ShortestLine

#### Signature

\`\`\`sql
GEOMETRY ST_ShortestLine (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the shortest line between two geometries

### ST_Simplify

#### Signature

\`\`\`sql
GEOMETRY ST_Simplify (geom GEOMETRY, tolerance DOUBLE)
\`\`\`

Returns a simplified version of the geometry

### ST_SimplifyPreserveTopology

#### Signature

\`\`\`sql
GEOMETRY ST_SimplifyPreserveTopology (geom GEOMETRY, tolerance DOUBLE)
\`\`\`

Returns a simplified version of the geometry that preserves topology

### ST_StartPoint

#### Signatures

\`\`\`sql
GEOMETRY ST_StartPoint (geom GEOMETRY)
POINT_2D ST_StartPoint (line LINESTRING_2D)
\`\`\`

Returns the start point of a LINESTRING.

### ST_TileEnvelope

#### Signature

\`\`\`sql
GEOMETRY ST_TileEnvelope (tile_zoom INTEGER, tile_x INTEGER, tile_y INTEGER)
\`\`\`

The \`ST_TileEnvelope\` scalar function generates tile envelope rectangular polygons from specified zoom level and tile indices.

### ST_Touches

#### Signature

\`\`\`sql
BOOLEAN ST_Touches (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geometries touch

### ST_Transform

#### Signatures

\`\`\`sql
BOX_2D ST_Transform (box BOX_2D, source_crs VARCHAR, target_crs VARCHAR)
BOX_2D ST_Transform (box BOX_2D, source_crs VARCHAR, target_crs VARCHAR, always_xy BOOLEAN)
POINT_2D ST_Transform (point POINT_2D, source_crs VARCHAR, target_crs VARCHAR)
POINT_2D ST_Transform (point POINT_2D, source_crs VARCHAR, target_crs VARCHAR, always_xy BOOLEAN)
GEOMETRY ST_Transform (geom GEOMETRY, source_crs VARCHAR, target_crs VARCHAR)
GEOMETRY ST_Transform (geom GEOMETRY, source_crs VARCHAR, target_crs VARCHAR, always_xy BOOLEAN)
\`\`\`

Transforms a geometry between two coordinate systems

### ST_Union

#### Signature

\`\`\`sql
GEOMETRY ST_Union (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the union of two geometries

### ST_VoronoiDiagram

#### Signature

\`\`\`sql
GEOMETRY ST_VoronoiDiagram (geom GEOMETRY)
\`\`\`

Returns the Voronoi diagram of the supplied MultiPoint geometry

### ST_Within

#### Signatures

\`\`\`sql
BOOLEAN ST_Within (geom1 POINT_2D, geom2 POLYGON_2D)
BOOLEAN ST_Within (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the first geometry is within the second

### ST_WithinProperly

#### Signature

\`\`\`sql
BOOLEAN ST_WithinProperly (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the first geometry "properly" is contained by the second geometry

### ST_X

#### Signatures

\`\`\`sql
DOUBLE ST_X (geom GEOMETRY)
DOUBLE ST_X (point POINT_2D)
\`\`\`

Returns the X coordinate of a point geometry

### ST_XMax

#### Signatures

\`\`\`sql
DOUBLE ST_XMax (geom GEOMETRY)
DOUBLE ST_XMax (point POINT_2D)
DOUBLE ST_XMax (line LINESTRING_2D)
DOUBLE ST_XMax (polygon POLYGON_2D)
DOUBLE ST_XMax (box BOX_2D)
FLOAT ST_XMax (box BOX_2DF)
\`\`\`

Returns the maximum X coordinate of a geometry

### ST_XMin

#### Signatures

\`\`\`sql
DOUBLE ST_XMin (geom GEOMETRY)
DOUBLE ST_XMin (point POINT_2D)
DOUBLE ST_XMin (line LINESTRING_2D)
DOUBLE ST_XMin (polygon POLYGON_2D)
DOUBLE ST_XMin (box BOX_2D)
FLOAT ST_XMin (box BOX_2DF)
\`\`\`

Returns the minimum X coordinate of a geometry

### ST_Y

#### Signatures

\`\`\`sql
DOUBLE ST_Y (geom GEOMETRY)
DOUBLE ST_Y (point POINT_2D)
\`\`\`

Returns the Y coordinate of a point geometry

### ST_YMax

#### Signatures

\`\`\`sql
DOUBLE ST_YMax (geom GEOMETRY)
DOUBLE ST_YMax (point POINT_2D)
DOUBLE ST_YMax (line LINESTRING_2D)
DOUBLE ST_YMax (polygon POLYGON_2D)
DOUBLE ST_YMax (box BOX_2D)
FLOAT ST_YMax (box BOX_2DF)
\`\`\`

Returns the maximum Y coordinate of a geometry

### ST_YMin

#### Signatures

\`\`\`sql
DOUBLE ST_YMin (geom GEOMETRY)
DOUBLE ST_YMin (point POINT_2D)
DOUBLE ST_YMin (line LINESTRING_2D)
DOUBLE ST_YMin (polygon POLYGON_2D)
DOUBLE ST_YMin (box BOX_2D)
FLOAT ST_YMin (box BOX_2DF)
\`\`\`

Returns the minimum Y coordinate of a geometry

### ST_Z

#### Signature

\`\`\`sql
DOUBLE ST_Z (geom GEOMETRY)
\`\`\`

Returns the Z coordinate of a point geometry

### ST_ZMFlag

#### Signatures

\`\`\`sql
UTINYINT ST_ZMFlag (geom GEOMETRY)
UTINYINT ST_ZMFlag (wkb WKB_BLOB)
\`\`\`

Returns a flag indicating the presence of Z and M values in the input geometry.

### ST_ZMax

#### Signature

\`\`\`sql
DOUBLE ST_ZMax (geom GEOMETRY)
\`\`\`

Returns the maximum Z coordinate of a geometry

### ST_ZMin

#### Signature

\`\`\`sql
DOUBLE ST_ZMin (geom GEOMETRY)
\`\`\`

Returns the minimum Z coordinate of a geometry
`;
