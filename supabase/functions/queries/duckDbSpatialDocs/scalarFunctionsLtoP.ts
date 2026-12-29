/** DuckDB Spatial scalar functions (ST_LineInterpolatePoint to ST_Points). */
export const DUCKDB_SPATIAL_SCALAR_L_TO_P = `### ST_LineInterpolatePoint

#### Signature

\`\`\`sql
GEOMETRY ST_LineInterpolatePoint (line GEOMETRY, fraction DOUBLE)
\`\`\`

Returns a point interpolated along a line at a fraction of total 2D length.

### ST_LineInterpolatePoints

#### Signature

\`\`\`sql
GEOMETRY ST_LineInterpolatePoints (line GEOMETRY, fraction DOUBLE, repeat BOOLEAN)
\`\`\`

Returns a multi-point interpolated along a line at a fraction of total 2D length.

### ST_LineMerge

#### Signatures

\`\`\`sql
GEOMETRY ST_LineMerge (geom GEOMETRY)
GEOMETRY ST_LineMerge (geom GEOMETRY, preserve_direction BOOLEAN)
\`\`\`

"Merges" the input line geometry, optionally taking direction into account.

### ST_LineString2DFromWKB

#### Signature

\`\`\`sql
GEOMETRY ST_LineString2DFromWKB (linestring LINESTRING_2D)
\`\`\`

Deserialize a LINESTRING_2D from a WKB encoded blob

### ST_LineSubstring

#### Signature

\`\`\`sql
GEOMETRY ST_LineSubstring (line GEOMETRY, start_fraction DOUBLE, end_fraction DOUBLE)
\`\`\`

Returns a substring of a line between two fractions of total 2D length.

### ST_M

#### Signature

\`\`\`sql
DOUBLE ST_M (geom GEOMETRY)
\`\`\`

Returns the M coordinate of a point geometry

### ST_MMax

#### Signature

\`\`\`sql
DOUBLE ST_MMax (geom GEOMETRY)
\`\`\`

Returns the maximum M coordinate of a geometry

### ST_MMin

#### Signature

\`\`\`sql
DOUBLE ST_MMin (geom GEOMETRY)
\`\`\`

Returns the minimum M coordinate of a geometry

### ST_MakeEnvelope

#### Signature

\`\`\`sql
GEOMETRY ST_MakeEnvelope (min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE)
\`\`\`

Create a rectangular polygon from min/max coordinates

### ST_MakeLine

#### Signatures

\`\`\`sql
GEOMETRY ST_MakeLine (geoms GEOMETRY[])
GEOMETRY ST_MakeLine (start GEOMETRY, end GEOMETRY)
\`\`\`

Create a LINESTRING from a list of POINT geometries

### ST_MakePolygon

#### Signatures

\`\`\`sql
GEOMETRY ST_MakePolygon (shell GEOMETRY)
GEOMETRY ST_MakePolygon (shell GEOMETRY, holes GEOMETRY[])
\`\`\`

Create a POLYGON from a LINESTRING shell

### ST_MakeValid

#### Signature

\`\`\`sql
GEOMETRY ST_MakeValid (geom GEOMETRY)
\`\`\`

Returns a valid representation of the geometry

### ST_MaximumInscribedCircle

#### Signatures

\`\`\`sql
STRUCT(center GEOMETRY, nearest GEOMETRY, radius DOUBLE) ST_MaximumInscribedCircle (geom GEOMETRY)
STRUCT(center GEOMETRY, nearest GEOMETRY, radius DOUBLE) ST_MaximumInscribedCircle (geom GEOMETRY, tolerance DOUBLE)
\`\`\`

Returns the maximum inscribed circle of the input geometry, optionally with a tolerance.

### ST_MinimumRotatedRectangle

#### Signature

\`\`\`sql
GEOMETRY ST_MinimumRotatedRectangle (geom GEOMETRY)
\`\`\`

Returns the minimum rotated rectangle that bounds the input geometry, finding the surrounding box that has the lowest area by using a rotated rectangle, rather than taking the lowest and highest coordinate values as per ST_Envelope().

### ST_Multi

#### Signature

\`\`\`sql
GEOMETRY ST_Multi (geom GEOMETRY)
\`\`\`

Turns a single geometry into a multi geometry.

### ST_NGeometries

#### Signature

\`\`\`sql
INTEGER ST_NGeometries (geom GEOMETRY)
\`\`\`

Returns the number of component geometries in a collection geometry.

### ST_NInteriorRings

#### Signatures

\`\`\`sql
INTEGER ST_NInteriorRings (geom GEOMETRY)
INTEGER ST_NInteriorRings (polygon POLYGON_2D)
\`\`\`

Returns the number of interior rings of a polygon

### ST_NPoints

#### Signatures

\`\`\`sql
UINTEGER ST_NPoints (geom GEOMETRY)
UBIGINT ST_NPoints (point POINT_2D)
UBIGINT ST_NPoints (linestring LINESTRING_2D)
UBIGINT ST_NPoints (polygon POLYGON_2D)
UBIGINT ST_NPoints (box BOX_2D)
\`\`\`

Returns the number of vertices within a geometry

### ST_Node

#### Signature

\`\`\`sql
GEOMETRY ST_Node (geom GEOMETRY)
\`\`\`

Returns a "noded" MultiLinestring, produced by combining a collection of input linestrings and adding additional vertices where they intersect.

### ST_Normalize

#### Signature

\`\`\`sql
GEOMETRY ST_Normalize (geom GEOMETRY)
\`\`\`

Returns the "normalized" representation of the geometry

### ST_NumGeometries

#### Signature

\`\`\`sql
INTEGER ST_NumGeometries (geom GEOMETRY)
\`\`\`

Returns the number of component geometries in a collection geometry.

### ST_NumInteriorRings

#### Signatures

\`\`\`sql
INTEGER ST_NumInteriorRings (geom GEOMETRY)
INTEGER ST_NumInteriorRings (polygon POLYGON_2D)
\`\`\`

Returns the number of interior rings of a polygon

### ST_NumPoints

#### Signatures

\`\`\`sql
UINTEGER ST_NumPoints (geom GEOMETRY)
UBIGINT ST_NumPoints (point POINT_2D)
UBIGINT ST_NumPoints (linestring LINESTRING_2D)
UBIGINT ST_NumPoints (polygon POLYGON_2D)
UBIGINT ST_NumPoints (box BOX_2D)
\`\`\`

Returns the number of vertices within a geometry

### ST_Overlaps

#### Signature

\`\`\`sql
BOOLEAN ST_Overlaps (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geometries overlap

### ST_Perimeter

#### Signatures

\`\`\`sql
DOUBLE ST_Perimeter (geom GEOMETRY)
DOUBLE ST_Perimeter (polygon POLYGON_2D)
DOUBLE ST_Perimeter (box BOX_2D)
\`\`\`

Returns the length of the perimeter of the geometry

### ST_Perimeter_Spheroid

#### Signatures

\`\`\`sql
DOUBLE ST_Perimeter_Spheroid (geom GEOMETRY)
DOUBLE ST_Perimeter_Spheroid (poly POLYGON_2D)
\`\`\`

Returns the length of the perimeter in meters using an ellipsoidal model of the earths surface

### ST_Point

#### Signature

\`\`\`sql
GEOMETRY ST_Point (x DOUBLE, y DOUBLE)
\`\`\`

Creates a GEOMETRY point

### ST_Point2D

#### Signature

\`\`\`sql
POINT_2D ST_Point2D (x DOUBLE, y DOUBLE)
\`\`\`

Creates a POINT_2D

### ST_Point2DFromWKB

#### Signature

\`\`\`sql
GEOMETRY ST_Point2DFromWKB (point POINT_2D)
\`\`\`

Deserialize a POINT_2D from a WKB encoded blob

### ST_Point3D

#### Signature

\`\`\`sql
POINT_3D ST_Point3D (x DOUBLE, y DOUBLE, z DOUBLE)
\`\`\`

Creates a POINT_3D

### ST_Point4D

#### Signature

\`\`\`sql
POINT_4D ST_Point4D (x DOUBLE, y DOUBLE, z DOUBLE, m DOUBLE)
\`\`\`

Creates a POINT_4D

### ST_PointN

#### Signatures

\`\`\`sql
GEOMETRY ST_PointN (geom GEOMETRY, index INTEGER)
POINT_2D ST_PointN (linestring LINESTRING_2D, index INTEGER)
\`\`\`

Returns the n'th vertex from the input geometry as a point geometry

### ST_PointOnSurface

#### Signature

\`\`\`sql
GEOMETRY ST_PointOnSurface (geom GEOMETRY)
\`\`\`

Returns a point guaranteed to lie on the surface of the geometry

### ST_Points

#### Signature

\`\`\`sql
GEOMETRY ST_Points (geom GEOMETRY)
\`\`\`

Collects all the vertices in the geometry into a MULTIPOINT
`;
