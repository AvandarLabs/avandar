/** DuckDB Spatial scalar functions (ST_Distance_GEOS to ST_Length_Spheroid). */
export const DUCKDB_SPATIAL_SCALAR_D_TO_L = `### ST_Distance_GEOS

#### Signature

\`\`\`sql
DOUBLE ST_Distance_GEOS (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the planar distance between two geometries

### ST_Distance_Sphere

#### Signatures

\`\`\`sql
DOUBLE ST_Distance_Sphere (geom1 GEOMETRY, geom2 GEOMETRY)
DOUBLE ST_Distance_Sphere (point1 POINT_2D, point2 POINT_2D)
\`\`\`

Returns the haversine (great circle) distance between two geometries.

### ST_Distance_Spheroid

#### Signature

\`\`\`sql
DOUBLE ST_Distance_Spheroid (p1 POINT_2D, p2 POINT_2D)
\`\`\`

Returns the distance between two geometries in meters using an ellipsoidal model of the earths surface

### ST_Dump

#### Signature

\`\`\`sql
STRUCT(geom GEOMETRY, path INTEGER[])[] ST_Dump (geom GEOMETRY)
\`\`\`

Dumps a geometry into a list of sub-geometries and their "path" in the original geometry.

### ST_EndPoint

#### Signatures

\`\`\`sql
GEOMETRY ST_EndPoint (geom GEOMETRY)
POINT_2D ST_EndPoint (line LINESTRING_2D)
\`\`\`

Returns the end point of a LINESTRING.

### ST_Envelope

#### Signature

\`\`\`sql
GEOMETRY ST_Envelope (geom GEOMETRY)
\`\`\`

Returns the minimum bounding rectangle of a geometry as a polygon geometry

### ST_Equals

#### Signature

\`\`\`sql
BOOLEAN ST_Equals (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geometries are "equal"

### ST_Extent

#### Signatures

\`\`\`sql
BOX_2D ST_Extent (geom GEOMETRY)
BOX_2D ST_Extent (wkb WKB_BLOB)
\`\`\`

Returns the minimal bounding box enclosing the input geometry

### ST_Extent_Approx

#### Signature

\`\`\`sql
BOX_2DF ST_Extent_Approx (geom GEOMETRY)
\`\`\`

Returns the approximate bounding box of a geometry, if available.

### ST_ExteriorRing

#### Signatures

\`\`\`sql
GEOMETRY ST_ExteriorRing (geom GEOMETRY)
LINESTRING_2D ST_ExteriorRing (polygon POLYGON_2D)
\`\`\`

Returns the exterior ring (shell) of a polygon geometry.

### ST_FlipCoordinates

#### Signatures

\`\`\`sql
GEOMETRY ST_FlipCoordinates (geom GEOMETRY)
POINT_2D ST_FlipCoordinates (point POINT_2D)
LINESTRING_2D ST_FlipCoordinates (linestring LINESTRING_2D)
POLYGON_2D ST_FlipCoordinates (polygon POLYGON_2D)
BOX_2D ST_FlipCoordinates (box BOX_2D)
\`\`\`

Returns a new geometry with the coordinates of the input geometry "flipped" so that x = y and y = x

### ST_Force2D

#### Signature

\`\`\`sql
GEOMETRY ST_Force2D (geom GEOMETRY)
\`\`\`

Forces the vertices of a geometry to have X and Y components

### ST_Force3DM

#### Signature

\`\`\`sql
GEOMETRY ST_Force3DM (geom GEOMETRY, m DOUBLE)
\`\`\`

Forces the vertices of a geometry to have X, Y and M components

### ST_Force3DZ

#### Signature

\`\`\`sql
GEOMETRY ST_Force3DZ (geom GEOMETRY, z DOUBLE)
\`\`\`

Forces the vertices of a geometry to have X, Y and Z components

### ST_Force4D

#### Signature

\`\`\`sql
GEOMETRY ST_Force4D (geom GEOMETRY, z DOUBLE, m DOUBLE)
\`\`\`

Forces the vertices of a geometry to have X, Y, Z and M components

### ST_GeomFromGeoJSON

#### Signatures

\`\`\`sql
GEOMETRY ST_GeomFromGeoJSON (geojson JSON)
GEOMETRY ST_GeomFromGeoJSON (geojson VARCHAR)
\`\`\`

Deserializes a GEOMETRY from a GeoJSON fragment.

### ST_GeomFromHEXEWKB

#### Signature

\`\`\`sql
GEOMETRY ST_GeomFromHEXEWKB (hexwkb VARCHAR)
\`\`\`

Deserialize a GEOMETRY from a HEX(E)WKB encoded string

### ST_GeomFromHEXWKB

#### Signature

\`\`\`sql
GEOMETRY ST_GeomFromHEXWKB (hexwkb VARCHAR)
\`\`\`

Deserialize a GEOMETRY from a HEX(E)WKB encoded string

### ST_GeomFromText

#### Signatures

\`\`\`sql
GEOMETRY ST_GeomFromText (wkt VARCHAR)
GEOMETRY ST_GeomFromText (wkt VARCHAR, ignore_invalid BOOLEAN)
\`\`\`

Deserialize a GEOMETRY from a WKT encoded string

### ST_GeomFromWKB

#### Signatures

\`\`\`sql
GEOMETRY ST_GeomFromWKB (wkb WKB_BLOB)
GEOMETRY ST_GeomFromWKB (blob BLOB)
\`\`\`

Deserializes a GEOMETRY from a WKB encoded blob

### ST_GeometryType

#### Signatures

\`\`\`sql
ANY ST_GeometryType (geom GEOMETRY)
ANY ST_GeometryType (point POINT_2D)
ANY ST_GeometryType (linestring LINESTRING_2D)
ANY ST_GeometryType (polygon POLYGON_2D)
ANY ST_GeometryType (wkb WKB_BLOB)
\`\`\`

Returns a 'GEOMETRY_TYPE' enum identifying the input geometry type. Possible enum return types are: \`POINT\`, \`LINESTRING\`, \`POLYGON\`, \`MULTIPOINT\`, \`MULTILINESTRING\`, \`MULTIPOLYGON\`, and \`GEOMETRYCOLLECTION\`.

### ST_HasM

#### Signatures

\`\`\`sql
BOOLEAN ST_HasM (geom GEOMETRY)
BOOLEAN ST_HasM (wkb WKB_BLOB)
\`\`\`

Check if the input geometry has M values.

### ST_HasZ

#### Signatures

\`\`\`sql
BOOLEAN ST_HasZ (geom GEOMETRY)
BOOLEAN ST_HasZ (wkb WKB_BLOB)
\`\`\`

Check if the input geometry has Z values.

### ST_Hilbert

#### Signatures

\`\`\`sql
UINTEGER ST_Hilbert (x DOUBLE, y DOUBLE, bounds BOX_2D)
UINTEGER ST_Hilbert (geom GEOMETRY, bounds BOX_2D)
UINTEGER ST_Hilbert (geom GEOMETRY)
UINTEGER ST_Hilbert (box BOX_2D, bounds BOX_2D)
UINTEGER ST_Hilbert (box BOX_2DF, bounds BOX_2DF)
\`\`\`

Encodes the X and Y values as the hilbert curve index for a curve covering the given bounding box.

### ST_Intersection

#### Signature

\`\`\`sql
GEOMETRY ST_Intersection (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns the intersection of two geometries

### ST_Intersects

#### Signatures

\`\`\`sql
BOOLEAN ST_Intersects (box1 BOX_2D, box2 BOX_2D)
BOOLEAN ST_Intersects (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the geometries intersect

### ST_Intersects_Extent

#### Signature

\`\`\`sql
BOOLEAN ST_Intersects_Extent (geom1 GEOMETRY, geom2 GEOMETRY)
\`\`\`

Returns true if the extent of two geometries intersects

### ST_IsClosed

#### Signature

\`\`\`sql
BOOLEAN ST_IsClosed (geom GEOMETRY)
\`\`\`

Check if a geometry is 'closed'

### ST_IsEmpty

#### Signatures

\`\`\`sql
BOOLEAN ST_IsEmpty (geom GEOMETRY)
BOOLEAN ST_IsEmpty (linestring LINESTRING_2D)
BOOLEAN ST_IsEmpty (polygon POLYGON_2D)
\`\`\`

Returns true if the geometry is "empty".

### ST_IsRing

#### Signature

\`\`\`sql
BOOLEAN ST_IsRing (geom GEOMETRY)
\`\`\`

Returns true if the geometry is a ring (both ST_IsClosed and ST_IsSimple).

### ST_IsSimple

#### Signature

\`\`\`sql
BOOLEAN ST_IsSimple (geom GEOMETRY)
\`\`\`

Returns true if the geometry is simple

### ST_IsValid

#### Signature

\`\`\`sql
BOOLEAN ST_IsValid (geom GEOMETRY)
\`\`\`

Returns true if the geometry is valid

### ST_Length

#### Signatures

\`\`\`sql
DOUBLE ST_Length (geom GEOMETRY)
DOUBLE ST_Length (linestring LINESTRING_2D)
\`\`\`

Returns the length of the input line geometry

### ST_Length_Spheroid

#### Signatures

\`\`\`sql
DOUBLE ST_Length_Spheroid (geom GEOMETRY)
DOUBLE ST_Length_Spheroid (line LINESTRING_2D)
\`\`\`

Returns the length of the input geometry in meters, using an ellipsoidal model of the earth
`;
