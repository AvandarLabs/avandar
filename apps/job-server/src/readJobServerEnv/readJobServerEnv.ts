import { z } from "zod";

const JobServerEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(8790),
  SUPABASE_URL: z.url(),
  SB_SECRET_KEY: z.string().min(1),
  AVA_JOB_SERVER_SECRET: z.string().min(16),
  JOB_SERVER_IDLE_EXIT_MS: z.coerce.number().int().positive().default(300_000),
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

function _dropBlankValues(
  environment: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(environment).filter((entry): entry is [string, string] => {
      return entry[1] !== undefined && entry[1].trim() !== "";
    }),
  );
}

/**
 * Reads and validates the job server's environment. A blank value counts as
 * missing. Throws an error that names every missing or invalid variable and
 * never repeats a value.
 */
export function readJobServerEnv(
  environment: Readonly<Record<string, string | undefined>>,
): JobServerEnv {
  const parsed = JobServerEnvSchema.safeParse(_dropBlankValues(environment));
  if (!parsed.success) {
    const variableNames = [
      ...new Set(
        parsed.error.issues.map((issue) => {
          return String(issue.path[0]);
        }),
      ),
    ].sort();
    throw new Error(
      `The job server cannot start. Missing or invalid environment variables: ${variableNames.join(", ")}.`,
    );
  }
  return {
    port: parsed.data.PORT,
    supabaseUrl: parsed.data.SUPABASE_URL,
    supabaseSecretKey: parsed.data.SB_SECRET_KEY,
    jobServerSecret: parsed.data.AVA_JOB_SERVER_SECRET,
    idleExitMs: parsed.data.JOB_SERVER_IDLE_EXIT_MS,
  };
}
