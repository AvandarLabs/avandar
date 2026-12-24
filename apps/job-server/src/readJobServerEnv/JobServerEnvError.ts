/**
 * Thrown by `readJobServerEnv` when required startup environment variables are
 * missing or invalid. Carries only variable names, never values, so startup
 * logging can report actionable diagnostics safely.
 */
export class JobServerEnvError extends Error {
  /** Stable error code for structured startup logs. */
  readonly code = "invalid_job_server_env" as const;
  /** Sorted names of the missing or invalid environment variables. */
  readonly variableNames: readonly string[];

  constructor(variableNames: readonly string[]) {
    const names = [...variableNames];
    super(
      `The job server cannot start. Missing or invalid environment variables: ${names.join(", ")}.`,
    );
    this.name = "JobServerEnvError";
    this.variableNames = names;
  }
}
