import { DUCKDB_SPATIAL_AGGREGATE_MACRO_TABLE } from "@sbfn/queries/duckDbSpatialDocs/aggregateMacroTableFunctions.ts";
import { DUCKDB_SPATIAL_SCALAR_A_TO_D } from "@sbfn/queries/duckDbSpatialDocs/scalarFunctionsAtoD.ts";
import { DUCKDB_SPATIAL_SCALAR_D_TO_L } from "@sbfn/queries/duckDbSpatialDocs/scalarFunctionsDtoL.ts";
import { DUCKDB_SPATIAL_SCALAR_L_TO_P } from "@sbfn/queries/duckDbSpatialDocs/scalarFunctionsLtoP.ts";
import { DUCKDB_SPATIAL_SCALAR_P_TO_Z } from "@sbfn/queries/duckDbSpatialDocs/scalarFunctionsPtoZ.ts";

/** Full DuckDB Spatial extension reference documentation for SQL prompts. */
export const DuckDbSpatialExtensionDocumentation = [
  DUCKDB_SPATIAL_SCALAR_A_TO_D,
  DUCKDB_SPATIAL_SCALAR_D_TO_L,
  DUCKDB_SPATIAL_SCALAR_L_TO_P,
  DUCKDB_SPATIAL_SCALAR_P_TO_Z,
  DUCKDB_SPATIAL_AGGREGATE_MACRO_TABLE,
].join("\n");
