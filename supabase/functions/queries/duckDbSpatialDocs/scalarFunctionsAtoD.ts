/** DuckDB Spatial scalar function reference (ST_Affine to ST_Distance). */
export const DUCKDB_SPATIAL_SCALAR_A_TO_D = `
# DuckDB Spatial Extension Documentation

## Scalar Functions

### ST_Affine

#### Signatures

\`\`\`sql
GEOMETRY ST_Affine (geom GEOMETRY, a DOUBLE, b DOUBLE, c DOUBLE, d DOUBLE, e DOUBLE, f DOUBLE, g DOUBLE, h DOUBLE, i DOUBLE, xoff DOUBLE, yoff DOUBLE, zoff DOUBLE)
GEOMETRY ST_Affine (geom GEOMETRY, a DOUBLE, b DOUBLE, d DOUBLE, e DOUBLE, xoff DOUBLE, yoff DOUBLE)
\`\`\`

Applies an affine transformation to a geometry.

### ST_Area

#### Signatures

\`\`\`sql
DOUBLE ST_Area (geom GEOMETRY)
DOUBLE ST_Area (polygon POLYGON_2D)
DOUBLE ST_Area (linestring LINESTRING_2D)
DOUBLE ST_Area (point POINT_2D)
DOUBLE ST_Area (box BOX_2D)
\`\`\`

Compute the area of a geometry.

### ST_Area_Spheroid

#### Signatures

\`\`\`sql
DOUBLE ST_Area_Spheroid (geom GEOMETRY)
DOUBLE ST_Area_Spheroid (poly POLYGON_2D)
\`\`\`

Returns the area of a geometry in meters, using an ellipsoidal model of the earth

### ST_AsGeoJSON

#### Signature

\`\`\`sql
JSON ST_AsGeoJSON (geom GEOMETRY)
\`\`\`

Returns the geometry as a GeoJSON fragment

### ST_AsHEXWKB

Returns the geometry as a HEXWKB string

#### Signature

\`\`\`sql
VARCHAR ST_AsHEXWKB (geom GEOMETRY)
\`\`\`

### ST_AsSVG

#### Signature

\`\`\`sql
VARCHAR ST_AsSVG (geom GEOMETRY, relative BOOLEAN, precision INTEGER)
\`\`\`

Convert the geometry into a SVG fragment or path

### ST_AsText

Returns the geometry as a WKT string

#### Signatures

\`\`\`sql
VARCHAR ST_AsText (geom GEOMETRY)
VARCHAR ST_AsText (point POINT_2D)
VARCHAR ST_AsText (linestring LINESTRING_2D)
VARCHAR ST_AsText (polygon POLYGON_2D)
VARCHAR ST_AsText (box BOX_2D)
\`\`\`

### ST_AsWKB

#### Signature

\`\`\`sql
WKB_BLOB ST_AsWKB (geom GEOMETRY)
\`\`\`

Returns the geometry as a WKB (Well-Known-Binary) blob

### ST_Azimuth

#### Signatures

\`\`\`sql
DOUBLE ST_Azimuth (origin GEOMETRY, target GEOMETRY)
DOUBLE ST_Azimuth (origin POINT_2D, target POINT_2D)
\`\`\`

Returns the azimuth (a clockwise angle measured from north) of two points in radian.

### ST_Boundary

#### Signature

\`\`\`sql
GEOMETRY ST_Boundary (geom GEOMETRY)
\`\`\`

Returns the "boundary" of a geometry

### ST_Buffer

#### Signatures

\`\`\`sql
GEOMETRY ST_Buffer (geom GEOMETRY, distance DOUBLE)
GEOMETRY ST_Buffer (geom GEOMETRY, distance DOUBLE, num_triangles INTEGER)
GEOMETRY ST_Buffer (geom GEOMETRY, distance DOUBLE, num_triangles INTEGER, cap_style VARCHAR, join_style VARCHAR, mitre_limit DOUBLE)
\`\`\`

Returns a buffer around the input geometry at the target distance

### ST_BuildArea

#### Signature

\`\`\`sql
GEOMETRY ST_BuildArea (geom GEOMETRY)
\`\`\`

Creates a polygonal geometry by attemtping to "fill in" the input geometry.

### ST_Centroid

#### Signatures

\`\`\`sql
GEOMETRY ST_Centroid (geom GEOMETRY)
POINT_2D ST_Centroid (point POINT_2D)
POINT_2D ST_Centroid (linestring LINESTRING_2D)
POINT_2D ST_Centroid (polygon POLYGON_2D)
POINT_2D ST_Centroid (box BOX_2D)
POINT_2D ST_Centroid (box BOX_2DF)
\`\`\`

Returns the centroid of a geometry

### ST_Collect

#### Signature

\`\`\`sql
GEOMETRY ST_Collect (geoms GEOMETRY[])
\`\`\`

Collects a list of geometries into a collection geometry.

### ST_CollectionExtract

#### Signatures

\`\`\`sql
GEOMETRY ST_CollectionExtract (geom GEOMETRY, type INTEGER)
GEOMETRY ST_CollectionExtract (geom GEOMETRY)
\`\`\`

Extracts geometries from a GeometryCollection into a typed multi geometry.

### ST_ConcaveHull

#### Signature

\`\`\`sql
GEOMETRY ST_ConcaveHull (geom GEOMETRY, ratio DOUBLE, allowHoles BOOLEAN)
\`\`\`

Returns the 'concave' hull of the input geometry, containing all of the source input's points, and which can be used to create polygons from points. The ratio parameter dictates the level of concavity; 1.0 returns the convex hull; and 0 indicates to return the most concave hull possible. Set allowHoles to a non-zero value to allow output containing holes.

### ST_Contains

#### Signatures

\`\`\`sql
BOOLEAN ST_Contains (geom1 POLYGON_2D, geom2 POINT_2D)
BOOLEAN ST_Contains (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the first geometry contains the second geometry

### ST_ContainsProperly

#### Signature

\`\`\`sql
BOOLEAN ST_ContainsProperly (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the first geometry "properly" contains the second geometry

### ST_ConvexHull

#### Signature

\`\`\`sql
GEOMETRY ST_ConvexHull (geom GEOMETRY)
\`\`\`

Returns the convex hull enclosing the geometry

### ST_CoverageInvalidEdges

#### Signatures

\`\`\`sql
GEOMETRY ST_CoverageInvalidEdges (geoms GEOMETRY[], tolerance DOUBLE)
GEOMETRY ST_CoverageInvalidEdges (geoms GEOMETRY[])
\`\`\`

Returns the invalid edges in a polygonal coverage, which are edges that are not shared by two polygons.

### ST_CoverageSimplify

#### Signatures

\`\`\`sql
GEOMETRY ST_CoverageSimplify (geoms GEOMETRY[], tolerance DOUBLE, simplify_boundary BOOLEAN)
GEOMETRY ST_CoverageSimplify (geoms GEOMETRY[], tolerance DOUBLE)
\`\`\`

Simplify the edges in a polygonal coverage, preserving the coverange by ensuring that the there are no seams between the resulting simplified polygons.

### ST_CoverageUnion

#### Signature

\`\`\`sql
GEOMETRY ST_CoverageUnion (geoms GEOMETRY[])
\`\`\`

Union all geometries in a polygonal coverage into a single geometry.

### ST_CoveredBy

#### Signature

\`\`\`sql
BOOLEAN ST_CoveredBy (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if geom1 is "covered by" geom2

### ST_Covers

#### Signature

\`\`\`sql
BOOLEAN ST_Covers (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geom1 "covers" geom2

### ST_Crosses

#### Signature

\`\`\`sql
BOOLEAN ST_Crosses (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if geom1 "crosses" geom2

### ST_DWithin

#### Signature

\`\`\`sql
BOOLEAN ST_DWithin (geom1 GEOMETRY, geom2 GEOMETRY, distance DOUBLE)
\`\`\`

Returns if two geometries are within a target distance of each-other

### ST_DWithin_GEOS

#### Signature

\`\`\`sql
BOOLEAN ST_DWithin_GEOS (geom1 GEOMETRY, geom2 GEOMETRY, distance DOUBLE)
\`\`\`

Returns if two geometries are within a target distance of each-other

### ST_DWithin_Spheroid

#### Signature

\`\`\`sql
BOOLEAN ST_DWithin_Spheroid (p1 POINT_2D, p2 POINT_2D, distance DOUBLE)
\`\`\`

Returns if two POINT_2D's are within a target distance in meters, using an ellipsoidal model of the earths surface

### ST_Difference

#### Signature

\`\`\`sql
GEOMETRY ST_Difference (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the "difference" between two geometries

### ST_Dimension

#### Signature

\`\`\`sql
INTEGER ST_Dimension (geom GEOMETRY)
\`\`\`

Returns the "topological dimension" of a geometry.

### ST_Disjoint

#### Signature

\`\`\`sql
BOOLEAN ST_Disjoint (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geometries are disjoint

### ST_Distance

#### Signatures

\`\`\`sql
DOUBLE ST_Distance (point1 POINT_2D, point2 POINT_2D)
DOUBLE ST_Distance (point POINT_2D, linestring LINESTRING_2D)
DOUBLE ST_Distance (linestring LINESTRING_2D, point POINT_2D)
DOUBLE ST_Distance (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the planar distance between two geometries
`;
