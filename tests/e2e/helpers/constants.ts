import path from "node:path";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";

/** Navbar workspace menu button shows the workspace display name. */
export const SEEDED_WORKSPACE_MENU_BUTTON_NAME = /E2E Test Workspace/i;

/**
 * Row count reported after DuckDB parses `california-covid-sample.csv`
 * (full file; differs from `wc -l` minus header due to loader semantics).
 */
export const CALIFORNIA_CSV_EXPECTED_ROW_COUNT = 14700;

/**
 * Rows shown in the import preview success callout
 * (`GlobalAppConfig.dataManagerApp.maxPreviewRows`). Large files cap here even
 * when the saved dataset contains more rows.
 */
export const DATA_IMPORT_MAX_PREVIEW_ROWS =
  GlobalAppConfig.dataManagerApp.maxPreviewRows;

/** California CSV path available to helpers tests. */
export const CALIFORNIA_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/california-covid-sample/california-covid-sample.csv",
);

/** Same dataset as {@link CALIFORNIA_CSV_PATH}, exported as `.xlsx`. */
export const CALIFORNIA_XLSX_PATH = path.join(
  process.cwd(),
  "tests/data/california-covid-sample/california-covid-sample.xlsx",
);

/** Cholera nyc xlsx path available to helpers tests. */
export const CHOLERA_NYC_XLSX_PATH = path.join(
  process.cwd(),
  "tests/data/fake_cholera_nyc_linelist_geocoded/fake_cholera_nyc_linelist_geocoded.xlsx",
);

/**
 * Data rows after DuckDB parses `fake_cholera_nyc_linelist_geocoded.xlsx`
 * (excludes header row).
 */
export const CHOLERA_NYC_XLSX_EXPECTED_ROW_COUNT = 17367;

/**
 * 100-row slice of {@link CALIFORNIA_CSV_PATH} for tests where dataset size
 * doesn't matter and the parse + sync cycle should be as fast as possible.
 */
export const SMALL_CALIFORNIA_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/small-california-covid-sample/small-california-covid-sample.csv",
);

/** Row count reported after DuckDB parses {@link SMALL_CALIFORNIA_CSV_PATH}. */
export const SMALL_CALIFORNIA_CSV_EXPECTED_ROW_COUNT = 100;

/**
 * 24 measles cases with coded columns (GENDER 1/2/9, hosp_yn Y/N, ses_cat
 * 1 to 4), onset dates, and case ids, for learning a dictionary from a
 * dataset.
 */
export const MEASLES_LINE_LIST_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/measles-line-list-small/measles-line-list-small.csv",
);

/** Row count DuckDB reports once it parses the measles line list CSV. */
export const MEASLES_LINE_LIST_CSV_EXPECTED_ROW_COUNT = 24;

/**
 * Two Kings measles line lists with one column layout (`CaseNo`, `GENDER`
 * coded 1/2/9, ISO `onset_dt`, `zip`), for combining datasets with a
 * crosswalk.
 */
export const CROSSWALK_KINGS_MARCH_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/crosswalk-line-lists/crosswalk-kings-2026-03.csv",
);

/** The April Kings line list, in the same layout as March. */
export const CROSSWALK_KINGS_APRIL_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/crosswalk-line-lists/crosswalk-kings-2026-04.csv",
);

/** Rows DuckDB reports once it parses either Kings line list. */
export const CROSSWALK_KINGS_CSV_EXPECTED_ROW_COUNT = 3;

/**
 * A Queens measles line list in another layout: `case_id`, `sex` coded
 * M/F/U, `rash_onset` as month/day/year text with one unreadable value
 * (so DuckDB keeps it text), and `zip_code`.
 */
export const CROSSWALK_QUEENS_MARCH_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/crosswalk-line-lists/crosswalk-queens-2026-03.csv",
);

/** Rows DuckDB reports once it parses the Queens line list. */
export const CROSSWALK_QUEENS_CSV_EXPECTED_ROW_COUNT = 12;

/**
 * Seven patient visits with a date and a temperature, for a per-month case
 * type field. See the README beside it.
 */
export const CASE_BUCKETED_VISITS_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/case-bucketed-visits/case-bucketed-visits.csv",
);

/**
 * Row count reported after DuckDB parses
 * {@link CASE_BUCKETED_VISITS_CSV_PATH}.
 */
export const CASE_BUCKETED_VISITS_CSV_EXPECTED_ROW_COUNT = 7;

/**
 * Thirty cases, `C001` to `C030`, each with an onset date and a district,
 * for the epidemiology plugin's cases data slot. The onset dates fall in four
 * MMWR weeks, starting 2023-12-31 (6 cases), 2024-01-07 (10), 2024-01-14 (9),
 * and 2024-01-21 (5). The districts are Ilala (14 cases), Kinondoni (10), and
 * Temeke (6), and every week has a case in each, so the epicurve stacked by
 * district draws 12 bars.
 */
export const CASE_LINE_LIST_CSV_PATH = path.join(
  process.cwd(),
  "tests/data/case-line-list/case-line-list.csv",
);

/** Row count reported after DuckDB parses {@link CASE_LINE_LIST_CSV_PATH}. */
export const CASE_LINE_LIST_CSV_EXPECTED_ROW_COUNT = 30;

/**
 * Real 10-page tagged PDF (see `public/test-data/pdf/README.md` for its
 * provenance and licence). Well under the 50-page import cap, so its page
 * geometry sniff finishes quickly.
 */
export const FRONTIERS_PERU_PDF_PATH = path.join(
  process.cwd(),
  "public/test-data/pdf/frontiers-peru-child-health-insurance.pdf",
);

/**
 * The OCHA Sudan Cholera Operational Update of 3 July 2025: page 1 carries the
 * choropleth this suite extracts, and the whole document is 3 pages.
 *
 * This is one of the two merge-gate documents (see
 * `src/workers/pdfSniff/gateDocuments.test.ts`), and the only one that is
 * committed. The IMC situation report has no confirmed redistribution licence,
 * so it is gitignored and may be absent, which makes it unusable here.
 */
export const OCHA_SUDAN_CHOLERA_PDF_PATH = path.join(
  process.cwd(),
  "public/test-data/pdf/gate/ocha-sudan-cholera-update-2025-07-03.pdf",
);

/** Page 1 of {@link OCHA_SUDAN_CHOLERA_PDF_PATH}, in PDF points. */
export const OCHA_SUDAN_CHOLERA_PAGE_SIZE_PT = {
  /** Width used by the helpers test assertions. */
  width: 595.276,
  /** Height used by the helpers test assertions. */
  height: 841.89,
} as const;

/** Directory of GIS geometry, boundary, and point CSV fixtures. */
const GIS_DATA_DIR = path.join(process.cwd(), "tests/data/gis");

/** Point, line, and polygon rows in WKT, WKB, and GeoJSON columns. */
export const GIS_GEOMETRY_FORMATS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "geometry-formats.csv",
);
/** Adjacent square polygons with code, name, and population. */
export const GIS_BOUNDARY_POLYGONS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "boundary-polygons.csv",
);
/** Lat/lng points with a numeric value column. */
export const GIS_LAT_LNG_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "lat-lng-points.csv",
);
/** Pre-aggregated boundary-key summary values. */
export const GIS_BOUNDARY_SUMMARY_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "boundary-summary.csv",
);

/** Parsed row count of {@link GIS_GEOMETRY_FORMATS_CSV_PATH}. */
export const GIS_GEOMETRY_FORMATS_ROW_COUNT = 4;
/** Parsed row count of {@link GIS_BOUNDARY_POLYGONS_CSV_PATH}. */
export const GIS_BOUNDARY_POLYGONS_ROW_COUNT = 4;
/** Parsed row count of {@link GIS_LAT_LNG_POINTS_CSV_PATH}. */
export const GIS_LAT_LNG_POINTS_ROW_COUNT = 8;
/** Parsed row count of {@link GIS_BOUNDARY_SUMMARY_CSV_PATH}. */
export const GIS_BOUNDARY_SUMMARY_ROW_COUNT = 7;

/**
 * Points with two tight groups a degree apart, so a fitted map clusters each
 * group into a single symbol. `cases` is the first numeric column, so a
 * graduated classification defaults to it, and `population` is a second
 * numeric column available as a normalization denominator.
 */
export const GIS_CLUSTER_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "cluster-points.csv",
);

/**
 * Fourteen points with text columns of varying cardinality (`country` = 1,
 * `facility_type` = 3, `district_code` = 12, `facility_name` = 14) for
 * categorical point color classification E2E tests.
 */
export const GIS_CATEGORICAL_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "categorical-points.csv",
);

/** Two valid rows plus two whose latitude only fits as a longitude. */
export const GIS_SWAPPED_LAT_LNG_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "swapped-lat-lng-points.csv",
);

/**
 * Four points sharing one coordinate and one point a degree away, so any
 * fixed-meter grid puts them in exactly two cells with counts four and one.
 */
export const GIS_GRID_BIN_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "grid-bin-points.csv",
);

/** Point WKT in EPSG:3857 whose WGS 84 equivalents sit near 10E 10N. */
export const GIS_WEB_MERCATOR_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "web-mercator-points.csv",
);

/** Parsed row count of {@link GIS_CLUSTER_POINTS_CSV_PATH}. */
export const GIS_CLUSTER_POINTS_ROW_COUNT = 8;
/** Parsed row count of {@link GIS_CATEGORICAL_POINTS_CSV_PATH}. */
export const GIS_CATEGORICAL_POINTS_ROW_COUNT = 14;
/** Parsed row count of {@link GIS_SWAPPED_LAT_LNG_POINTS_CSV_PATH}. */
export const GIS_SWAPPED_LAT_LNG_POINTS_ROW_COUNT = 4;
/** Parsed row count of {@link GIS_GRID_BIN_POINTS_CSV_PATH}. */
export const GIS_GRID_BIN_POINTS_ROW_COUNT = 5;
/** Parsed row count of {@link GIS_WEB_MERCATOR_POINTS_CSV_PATH}. */
export const GIS_WEB_MERCATOR_POINTS_ROW_COUNT = 3;

/**
 * Dated points clustered near 10E 10N, plus one later-week outlier at 11E 10N.
 * `observed_at` is the map time column; `cases` is unused numeric payload.
 */
export const GIS_DATED_POINTS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "dated-points.csv",
);

/** One P-code polygon covering 10E 10N for buffer and go-to flows. */
export const GIS_PCODE_POLYGON_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "pcode-polygon.csv",
);

/** Parsed row count of {@link GIS_DATED_POINTS_CSV_PATH}. */
export const GIS_DATED_POINTS_ROW_COUNT = 9;
/** Parsed row count of {@link GIS_PCODE_POLYGON_CSV_PATH}. */
export const GIS_PCODE_POLYGON_ROW_COUNT = 1;

/** Two lower-Manhattan exposure sites as latitude and longitude. */
export const GIS_NYC_EXPOSURE_SITES_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "nyc-exposure-sites.csv",
);

/** Parsed row count of {@link GIS_NYC_EXPOSURE_SITES_CSV_PATH}. */
export const GIS_NYC_EXPOSURE_SITES_ROW_COUNT = 2;

/**
 * The same two sites as {@link GIS_NYC_EXPOSURE_SITES_CSV_PATH}, as Parquet,
 * so a spec can seed them as a catalog listing instead of uploading the CSV.
 */
export const GIS_NYC_EXPOSURE_SITES_PARQUET_PATH = path.join(
  GIS_DATA_DIR,
  "nyc-exposure-sites.parquet",
);

/**
 * 35 NYC school points (WKT `the_geom`, name in `loc_name`) around
 * {@link GIS_NYC_EXPOSURE_SITES_CSV_PATH}, with none near the edge of a
 * half-mile ring around either site.
 */
export const GIS_NYC_SCHOOL_POINTS_PARQUET_PATH = path.join(
  GIS_DATA_DIR,
  "nyc-school-points-near-sites.parquet",
);

/** Directory of the export and disputed-boundary GIS fixtures. */
const GIS_WAVE_E_DATA_DIR = path.join(process.cwd(), "tests/data/gis-wave-e");

/**
 * Four adjacent polygons: two `status = Agreed`, one `Disputed`, one
 * `Undetermined`, each a GeoJSON polygon string near 10E-12E, 10N-12N.
 */
export const GIS_DISPUTED_BOUNDARIES_CSV_PATH = path.join(
  GIS_WAVE_E_DATA_DIR,
  "disputed-boundaries.csv",
);

/** Parsed row count of {@link GIS_DISPUTED_BOUNDARIES_CSV_PATH}. */
export const GIS_DISPUTED_BOUNDARIES_ROW_COUNT = 4;

/** Directory of the Parquet copies the threshold-colors spec seeds. */
const GIS_THRESHOLD_COLORS_DATA_DIR = path.join(
  process.cwd(),
  "tests/data/gis-threshold-colors",
);

/**
 * 25 Manhattan rows of NYC's Modified ZIP Code Tabulation Areas (MODZCTA):
 * `modzcta` keys and WKT `the_geom` multipolygons.
 */
export const GIS_MODZCTA_MANHATTAN_PARQUET_PATH = path.join(
  GIS_THRESHOLD_COLORS_DATA_DIR,
  "modzcta-manhattan.parquet",
);

/**
 * The 2024-2025 New York State School Immunization Survey rows inside
 * {@link GIS_MODZCTA_MANHATTAN_PARQUET_PATH}: WKT `location` points and
 * `percent_immunized_measles` stored as a fraction (0.95, not 95).
 */
export const GIS_SCHOOL_IMMUNIZATION_MANHATTAN_PARQUET_PATH = path.join(
  GIS_THRESHOLD_COLORS_DATA_DIR,
  "school-immunization-manhattan.parquet",
);

/** Same data as {@link SMALL_CALIFORNIA_CSV_PATH}, exported as `.xlsx`. */
export const SMALL_CALIFORNIA_XLSX_PATH = path.join(
  process.cwd(),
  "tests/data/small-california-covid-sample/small-california-covid-sample.xlsx",
);

/** 100-row slice of {@link CHOLERA_NYC_XLSX_PATH}. */
export const SMALL_CHOLERA_NYC_XLSX_PATH = path.join(
  process.cwd(),
  "tests/data/small-fake_cholera_nyc_linelist_geocoded/small-fake_cholera_nyc_linelist_geocoded.xlsx",
);

/** Expected cholera column names available to helpers tests. */
export const EXPECTED_CHOLERA_COLUMN_NAMES = [
  "id",
  "latitude",
  "longitude",
  "address",
  "number_of_cases",
] as const;

/**
 * Preview callout row count for imports where the file exceeds
 * {@link DATA_IMPORT_MAX_PREVIEW_ROWS}.
 */
export function formatImportPreviewRowCount(fileRowCount: number): string {
  const previewRows = Math.min(fileRowCount, DATA_IMPORT_MAX_PREVIEW_ROWS);
  return previewRows.toLocaleString("en-US");
}

/** Expected CSV column names available to helpers tests. */
export const EXPECTED_CSV_COLUMN_NAMES = [
  "Province_State",
  "Admin2",
  "Lat",
  "Long_",
  "date",
  "daily_new_cases",
] as const;

/**
 * Invented addresses for finding locations: a repeated address, a row with no
 * street, a row with no city, and a row with neither. See
 * `find-locations.spec.ts` for what each row is looked up as.
 */
export const FIND_LOCATIONS_CSV_PATH = path.join(
  GIS_DATA_DIR,
  "find-locations-addresses.csv",
);

/** Parsed row count of {@link FIND_LOCATIONS_CSV_PATH}. */
export const FIND_LOCATIONS_ROW_COUNT = 8;

/**
 * Set to `1` to say that this run owns the local stack's job queue: no other
 * job server or worker is connected to it until the run ends.
 */
export const FIND_LOCATIONS_EXCLUSIVE_QUEUE_ENV =
  "AVA_E2E_EXCLUSIVE_JOB_QUEUE";
