import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";
import { z } from "zod";

/**
 * Largest positive delay Node's `setTimeout` accepts without overflowing into
 * a 1 ms timer (2^31 - 1 milliseconds).
 */
export const MAX_IDLE_EXIT_MS = 2_147_483_647;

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
});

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
};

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
  };
}
