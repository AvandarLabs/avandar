import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";
import { z } from "zod";

/**
 * Largest positive delay Node's `setTimeout` accepts without overflowing into
 * a 1 ms timer (2^31 - 1 milliseconds).
 */
export const MAX_IDLE_EXIT_MS = 2_147_483_647;

/** Default Geoapify base URL for dataset batch geocoding requests. */
export const DEFAULT_GEOAPIFY_BASE_URL = "https://api.geoapify.com";

/** Default global UTC-day lookup ceiling for dataset batch geocoding. */
export const DEFAULT_GEOCODING_DAILY_LOOKUP_CEILING = 2_400;

/** The job server's settings, read once at startup. */
export type JobServerEnv = {
  /** Port the HTTP server listens on. */
  port: number;
  supabaseUrl: string;
  /** Service-role key. Bypasses RLS: never log it. */
  supabaseSecretKey: string;
  /** Shared secret `POST /wake` requires as a bearer token. */
  jobServerSecret: string;
  /** How long the server waits with nothing to claim before it exits. */
  idleExitMs: number;
  /**
   * Optional Geoapify API key for `geocode_dataset` jobs. Missing or blank
   * values leave startup unaffected and fail only dataset geocoding runs.
   */
  geoapifyApiKey: string | undefined;
  /** Trusted base URL for Geoapify batch geocoding requests. */
  geoapifyBaseUrl: string;
  /** Global UTC-day lookup ceiling enforced across all workspaces. */
  geocodingDailyLookupCeiling: number;
};

const MAX_GEOCODING_DAILY_LOOKUP_CEILING = 2_147_483_647;
const AUTHORITY_CREDENTIALS_PATTERN = /^https?:\/\/[^/]*@/i;
const DECIMAL_DIGITS_PATTERN = /^\d+$/;
const WHITESPACE_PATTERN = /\s/;

function _isValidGeoapifyBaseUrl(value: string): boolean {
  if (
    value.includes("?") ||
    value.includes("#") ||
    WHITESPACE_PATTERN.test(value) ||
    AUTHORITY_CREDENTIALS_PATTERN.test(value)
  ) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    parsed.hostname.length > 0 &&
    parsed.username === "" &&
    parsed.password === "" &&
    parsed.search === "" &&
    parsed.hash === ""
  );
}

// Operational note: a stale job becomes reclaimable after 120 s and the idle
// poll runs every 30 s, so values below 150_000 ms allow the process to exit
// before an in-process stale retry. Shorter positive values remain permitted
// for controlled local smoke overrides.
const JobServerEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(8790),
  SUPABASE_URL: z.url(),
  SB_SECRET_KEY: z.string().min(1),
  AVA_JOB_SERVER_SECRET: z.string().min(16),
  JOB_SERVER_IDLE_EXIT_MS: z.coerce
    .number()
    .int()
    .positive()
    .max(MAX_IDLE_EXIT_MS)
    .default(300_000),
  GEOAPIFY_API_KEY: z.string().min(1).optional(),
  GEOAPIFY_BASE_URL: z
    .string()
    .refine(_isValidGeoapifyBaseUrl)
    .default(DEFAULT_GEOAPIFY_BASE_URL),
  GEOCODING_DAILY_LOOKUP_CEILING: z
    .string()
    .regex(DECIMAL_DIGITS_PATTERN)
    .transform((value) => {
      return Number(value);
    })
    .pipe(z.number().int().positive().max(MAX_GEOCODING_DAILY_LOOKUP_CEILING))
    .default(DEFAULT_GEOCODING_DAILY_LOOKUP_CEILING),
});

function _normalizeValues(
  environment: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(environment).flatMap(([key, rawValue]) => {
      const trimmed = rawValue?.trim();
      return trimmed ? [[key, trimmed]] : [];
    }),
  );
}

/**
 * Reads and validates the job server's environment. Surrounding whitespace is
 * stripped before validation and blank values count as missing. Throws a
 * `JobServerEnvError` naming every missing or invalid variable without
 * repeating any value.
 */
export function readJobServerEnv(
  environment: Readonly<Record<string, string | undefined>>,
): JobServerEnv {
  const parsed = JobServerEnvSchema.safeParse(_normalizeValues(environment));
  if (!parsed.success) {
    const variableNames = [
      ...new Set(
        parsed.error.issues.map((issue) => {
          return String(issue.path[0]);
        }),
      ),
    ].sort();
    throw new JobServerEnvError(variableNames);
  }
  return {
    port: parsed.data.PORT,
    supabaseUrl: parsed.data.SUPABASE_URL,
    supabaseSecretKey: parsed.data.SB_SECRET_KEY,
    jobServerSecret: parsed.data.AVA_JOB_SERVER_SECRET,
    idleExitMs: parsed.data.JOB_SERVER_IDLE_EXIT_MS,
    geoapifyApiKey: parsed.data.GEOAPIFY_API_KEY,
    geoapifyBaseUrl: parsed.data.GEOAPIFY_BASE_URL,
    geocodingDailyLookupCeiling: parsed.data.GEOCODING_DAILY_LOOKUP_CEILING,
  };
}
