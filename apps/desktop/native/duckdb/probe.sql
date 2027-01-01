-- Offline spatial, Parquet, JSON, and ICU verification workload for DuckDB 1.5.5.

-- @query create_parquet_fixture
COPY (
  SELECT * FROM (VALUES
    (1, '{"category":"alpha","weight":10,"nested":{"flag":true}}', TIMESTAMPTZ '2026-02-01 02:30:00+00'),
    (2, '{"category":"beta","weight":20,"nested":{"flag":false}}', TIMESTAMPTZ '2026-02-01 05:15:00+00'),
    (3, '{"category":"gamma","weight":30,"nested":{"flag":true}}', TIMESTAMPTZ '2026-02-15 18:00:00+00')
  ) AS fixture_data(id, payload, recorded_at)
) TO '__PARQUET_PATH__' (FORMAT PARQUET);

-- @query load_parquet_fixture
CREATE TEMP TABLE parquet_fixture AS
SELECT id, payload, recorded_at
FROM read_parquet('__PARQUET_PATH__');

-- @query json_extract_rows
SELECT
  id,
  json_extract_string(payload, '$.category') AS category,
  CAST(json_extract(payload, '$.weight') AS INTEGER) AS weight,
  CAST(json_extract(payload, '$.nested.flag') AS BOOLEAN) AS flag
FROM parquet_fixture
ORDER BY id;

-- @query month_counts_ny
SELECT
  strftime(recorded_at AT TIME ZONE 'America/New_York', '%Y-%m') AS ny_month,
  CAST(COUNT(*) AS INTEGER) AS row_count
FROM parquet_fixture
GROUP BY ny_month
ORDER BY ny_month;

-- @query transform_point
SELECT
  ST_X(ST_Transform(ST_Point(1, 0), 'EPSG:4326', 'EPSG:3857', always_xy := true)) AS x,
  ST_Y(ST_Transform(ST_Point(1, 0), 'EPSG:4326', 'EPSG:3857', always_xy := true)) AS y;

-- @query transform_projected_crs
SELECT
  ST_X(ST_Transform(ST_Point(-73.9857, 40.7484), 'EPSG:4326', 'EPSG:2263', always_xy := true)) AS x,
  ST_Y(ST_Transform(ST_Point(-73.9857, 40.7484), 'EPSG:4326', 'EPSG:2263', always_xy := true)) AS y;

-- @query polygon_intersects
SELECT
  ST_Intersects(
    ST_GeomFromText('POLYGON((0 0, 2 0, 2 2, 0 2, 0 0))'),
    ST_GeomFromText('POLYGON((1 1, 3 1, 3 3, 1 3, 1 1))')
  ) AS overlapping_intersects,
  ST_Intersects(
    ST_GeomFromText('POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))'),
    ST_GeomFromText('POLYGON((2 2, 3 2, 3 3, 2 3, 2 2))')
  ) AS disjoint_intersects;

-- @query buffer_area
SELECT
  ST_Area(ST_Buffer(ST_Point(0, 0), 1.0)) AS buffer_area;

-- @query proj_metadata
SELECT
  duckdb_proj_version() AS proj_version,
  duckdb_proj_compiled_version() AS proj_compiled_version;

-- @query loaded_extensions
SELECT extension_name
FROM duckdb_extensions()
WHERE loaded = true
ORDER BY extension_name;
