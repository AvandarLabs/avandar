/** DuckDB Spatial aggregate, macro, and table function reference. */
export const DUCKDB_SPATIAL_AGGREGATE_MACRO_TABLE = `## Aggregate Functions

### ST_CoverageInvalidEdges_Agg

#### Signatures

\`\`\`sql
GEOMETRY ST_CoverageInvalidEdges_Agg (col0 GEOMETRY)
GEOMETRY ST_CoverageInvalidEdges_Agg (col0 GEOMETRY, col1 DOUBLE)
\`\`\`

Returns the invalid edges of a coverage geometry

### ST_CoverageSimplify_Agg

#### Signatures

\`\`\`sql
GEOMETRY ST_CoverageSimplify_Agg (col0 GEOMETRY, col1 DOUBLE)
GEOMETRY ST_CoverageSimplify_Agg (col0 GEOMETRY, col1 DOUBLE, col2 BOOLEAN)
\`\`\`

Simplifies a set of geometries while maintaining coverage

### ST_CoverageUnion_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_CoverageUnion_Agg (col0 GEOMETRY)
\`\`\`

Unions a set of geometries while maintaining coverage

### ST_Envelope_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_Envelope_Agg (col0 GEOMETRY)
\`\`\`

Alias for [ST_Extent_Agg](#st_extent_agg). Computes the minimal-bounding-box polygon containing the set of input geometries.

### ST_Extent_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_Extent_Agg (col0 GEOMETRY)
\`\`\`

Computes the minimal-bounding-box polygon containing the set of input geometries

### ST_Intersection_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_Intersection_Agg (col0 GEOMETRY)
\`\`\`

Computes the intersection of a set of geometries

### ST_MemUnion_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_MemUnion_Agg (col0 GEOMETRY)
\`\`\`

Computes the union of a set of input geometries. Slower, but might be more memory efficient than ST_UnionAgg as each geometry is merged into the union individually rather than all at once.

### ST_Union_Agg

#### Signature

\`\`\`sql
GEOMETRY ST_Union_Agg (col0 GEOMETRY)
\`\`\`

Computes the union of a set of input geometries

## Macro Functions

### ST_Rotate

#### Signature

\`\`\`sql
GEOMETRY ST_Rotate (geom GEOMETRY, radians double)
\`\`\`

Alias of ST_RotateZ

### ST_RotateX

#### Signature

\`\`\`sql
GEOMETRY ST_RotateX (geom GEOMETRY, radians double)
\`\`\`

Rotates a geometry around the X axis. This is a shorthand macro for calling ST_Affine.

### ST_RotateY

#### Signature

\`\`\`sql
GEOMETRY ST_RotateY (geom GEOMETRY, radians double)
\`\`\`

Rotates a geometry around the Y axis. This is a shorthand macro for calling ST_Affine.

### ST_RotateZ

#### Signature

\`\`\`sql
GEOMETRY ST_RotateZ (geom GEOMETRY, radians double)
\`\`\`

Rotates a geometry around the Z axis. This is a shorthand macro for calling ST_Affine.

### ST_Scale

#### Signatures

\`\`\`sql
GEOMETRY ST_Scale (geom GEOMETRY, xs double, ys double, zs double)
GEOMETRY ST_Scale (geom GEOMETRY, xs double, ys double)
\`\`\`

### ST_TransScale

#### Signature

\`\`\`sql
GEOMETRY ST_TransScale (geom GEOMETRY, dx double, dy double, xs double, ys double)
\`\`\`

Translates and then scales a geometry in X and Y direction. This is a shorthand macro for calling ST_Affine.

### ST_Translate

#### Signatures

\`\`\`sql
GEOMETRY ST_Translate (geom GEOMETRY, dx double, dy double, dz double)
GEOMETRY ST_Translate (geom GEOMETRY, dx double, dy double)
\`\`\`

## Table Functions

### ST_Drivers

#### Signature

\`\`\`sql
ST_Drivers ()
\`\`\`

Returns the list of supported GDAL drivers and file formats

### ST_GeneratePoints

#### Signature

\`\`\`sql
ST_GeneratePoints (col0 BOX_2D, col1 BIGINT)
ST_GeneratePoints (col0 BOX_2D, col1 BIGINT, col2 BIGINT)
\`\`\`

Generates a set of random points within the specified bounding box.

### ST_Read

#### Signature

\`\`\`sql
ST_Read (col0 VARCHAR, keep_wkb BOOLEAN, max_batch_size INTEGER, sequential_layer_scan BOOLEAN, layer VARCHAR, sibling_files VARCHAR[], spatial_filter WKB_BLOB, spatial_filter_box BOX_2D, allowed_drivers VARCHAR[], open_options VARCHAR[])
\`\`\`

Read and import a variety of geospatial file formats using the GDAL library.

### ST_ReadOSM

#### Signature

\`\`\`sql
ST_ReadOSM (col0 VARCHAR)
\`\`\`

The \`ST_ReadOsm()\` table function enables reading compressed OpenStreetMap data directly from a \`.osm.pbf file.\`

### ST_ReadSHP

#### Signature

\`\`\`sql
ST_ReadSHP (col0 VARCHAR, encoding VARCHAR)
\`\`\`

Read a Shapefile without relying on the GDAL library

### ST_Read_Meta

#### Signature

\`\`\`sql
ST_Read_Meta (col0 VARCHAR)
ST_Read_Meta (col0 VARCHAR[])
\`\`\`

Read the metadata from a variety of geospatial file formats using the GDAL library.
`;
