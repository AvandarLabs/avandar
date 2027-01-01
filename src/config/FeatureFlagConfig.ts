import type { Registry } from "@avandar/utils";

/**
 * Feature flags are used to enable or disable certain features in the app.
 * They are defined in the .env file and are separated by semicolons.
 *
 * **NOTE**: each flag is a key of this `as const` object, rather than a bare
 * member of a string literal union, so that each flag carries its own
 * documentation. The `FeatureFlag` type is the union of the flag values.
 */
export const FeatureFlag = {
  /**
   * Open and create pages in the new page editor. Pages it made stay readable
   * to nobody else until they can be published.
   */
  EnableDataPages: "enable-data-pages",

  /**
   * Disable self-registration.
   * When this is on, the registration page will display a message telling
   * the user the app is not accepting new users.
   *
   * **NOTE**: the Supabase auth API will still allow registrations if it
   * receives a valid request. To disable this you will need to actually
   * go to your Supabase auth settings and disable allowing new users
   * to sign up.
   */
  DisableSelfRegistration: "disable-self-registration",

  /**
   * Disable manually entered attributes. Users are not allowed to manually
   * change the values of concept attributes. This will be removed once the
   * feature is ready.
   */
  DisableManualData: "disable-manual-data",

  /** Disable the Geo Explorer feature. */
  DisableGeoExplorer: "disable-geo-explorer",

  /** Disable the Profile Manager feature. */
  DisableProfileManager: "disable-profile-manager",

  /**
   * Enable the in-app user feedback widget (Featurebase).
   *
   * When this is on, the feedback button will be enabled. By default, it is
   * disabled. Enable this only if you want to allow users to submit feedback.
   * This requires a Featurebase account and organization setup.
   */
  EnableUserFeedback: "enable-user-feedback",

  /**
   * Disable the DuckDB-WASM spatial extension.
   *
   * DuckDB-WASM fetches the spatial extension binary at runtime from
   * `extensions.duckdb.org`. In environments where outbound network access
   * is restricted (sandboxed dev containers, offline demos) the fetch
   * stalls DuckDB initialization. This flag skips the `LOAD spatial;`
   * call so the rest of the database boots and CSV / XLSX / Parquet
   * paths keep working, at the cost of any geo queries that rely on
   * spatial functions.
   */
  DisableDuckDbSpatial: "disable-duckdb-spatial",

  /**
   * Show the Isochrone map tool in the GIS cluster.
   *
   * The control stays a later-release disabled slot until the isochrone
   * feature is implemented. Off by default so the toolbar only shows tools
   * that work.
   */
  EnableGisIsochrone: "enable-gis-isochrone",
} as const;

/** One of the values of `FeatureFlag`. */
export type FeatureFlag = (typeof FeatureFlag)[keyof typeof FeatureFlag];

/** Feature flag config available to config callers. */
export const FeatureFlagConfig = {
  [FeatureFlag.EnableDataPages]: undefined,
  [FeatureFlag.DisableSelfRegistration]: undefined,
  [FeatureFlag.DisableManualData]: undefined,
  [FeatureFlag.DisableGeoExplorer]: undefined,
  [FeatureFlag.DisableProfileManager]: undefined,
  [FeatureFlag.EnableUserFeedback]: undefined,
  [FeatureFlag.DisableDuckDbSpatial]: undefined,
  [FeatureFlag.EnableGisIsochrone]: undefined,
} as const satisfies Registry<FeatureFlag>;

/** Checks whether flag enabled applies. */
export function isFlagEnabled(featureFlag: FeatureFlag): boolean {
  const envFlagsStr = import.meta.env.VITE_FEATURE_FLAGS;
  if (envFlagsStr && typeof envFlagsStr === "string") {
    const flags = envFlagsStr.split(",");
    return flags.includes(featureFlag);
  }
  return false;
}
