import { describeStartupError } from "@job-server/logging/describeStartupError/describeStartupError";
import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";
import { describe, expect, it } from "vitest";

describe("describeStartupError", () => {
  it("keeps variable names and message for a JobServerEnvError", () => {
    const error = new JobServerEnvError([
      "AVA_JOB_SERVER_SECRET",
      "SUPABASE_URL",
    ]);

    expect(describeStartupError(error)).toEqual({
      errorName: "JobServerEnvError",
      errorCode: "invalid_job_server_env",
      variableNames: ["AVA_JOB_SERVER_SECRET", "SUPABASE_URL"],
      msg: "The job server cannot start. Missing or invalid environment variables: AVA_JOB_SERVER_SECRET, SUPABASE_URL.",
    });
  });

  it("drops the message of a plain Error even when it matches the env prefix", () => {
    const spoofed = new Error(
      "The job server cannot start. Missing or invalid environment variables: SYNTHETIC_SECRET_VALUE",
    );

    const described = describeStartupError(spoofed);

    expect(described).toEqual({
      errorName: "Error",
      msg: "The job server failed to start.",
    });
    expect(JSON.stringify(described)).not.toContain("SYNTHETIC_SECRET_VALUE");
  });

  it("keeps only the error name and code for an arbitrary startup failure", () => {
    const error = Object.assign(new Error("Dial failed for 350 Fifth Avenue"), {
      code: "ECONNREFUSED",
    });

    const described = describeStartupError(error);

    expect(described).toEqual({
      errorName: "Error",
      errorCode: "ECONNREFUSED",
      msg: "The job server failed to start.",
    });
    expect(JSON.stringify(described)).not.toContain("Fifth Avenue");
  });
});
