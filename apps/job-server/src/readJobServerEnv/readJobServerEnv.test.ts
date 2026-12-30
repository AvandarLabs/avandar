import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";
import {
  MAX_IDLE_EXIT_MS,
  readJobServerEnv,
} from "@job-server/readJobServerEnv/readJobServerEnv";
import { describe, expect, it } from "vitest";

const REQUIRED_ENV = {
  SUPABASE_URL: "http://127.0.0.1:54321",
  SB_SECRET_KEY: "sb_secret_example",
  AVA_JOB_SERVER_SECRET: "example-shared-secret-0001",
};

describe("readJobServerEnv", () => {
  it("reads every variable", () => {
    const env = readJobServerEnv({
      ...REQUIRED_ENV,
      PORT: "9000",
      JOB_SERVER_IDLE_EXIT_MS: "60000",
    });

    expect(env).toEqual({
      port: 9000,
      supabaseUrl: "http://127.0.0.1:54321",
      supabaseSecretKey: "sb_secret_example",
      jobServerSecret: "example-shared-secret-0001",
      idleExitMs: 60_000,
    });
  });

  it("defaults the port to 8790 and the idle exit to five minutes", () => {
    const env = readJobServerEnv(REQUIRED_ENV);

    expect(env.port).toBe(8790);
    expect(env.idleExitMs).toBe(300_000);
  });

  it("treats a blank value as missing", () => {
    expect(() => {
      return readJobServerEnv({ ...REQUIRED_ENV, SB_SECRET_KEY: "   " });
    }).toThrow("SB_SECRET_KEY");
  });

  it("names every missing or invalid variable without repeating its value", () => {
    const readWithBadValues = () => {
      return readJobServerEnv({
        AVA_JOB_SERVER_SECRET: "too-short",
        PORT: "not-a-port",
      });
    };

    expect(readWithBadValues).toThrow(
      "AVA_JOB_SERVER_SECRET, PORT, SB_SECRET_KEY, SUPABASE_URL",
    );
    expect(readWithBadValues).not.toThrow("too-short");
  });

  it("trims surrounding whitespace from env values before validation", () => {
    const env = readJobServerEnv({
      SUPABASE_URL: "  http://127.0.0.1:54321  ",
      SB_SECRET_KEY: "  sb_secret_example  ",
      AVA_JOB_SERVER_SECRET: "  example-shared-secret-0001  ",
      PORT: "  9000  ",
      JOB_SERVER_IDLE_EXIT_MS: "  60000  ",
    });

    expect(env).toEqual({
      port: 9000,
      supabaseUrl: "http://127.0.0.1:54321",
      supabaseSecretKey: "sb_secret_example",
      jobServerSecret: "example-shared-secret-0001",
      idleExitMs: 60_000,
    });
  });

  it("rejects a whitespace-padded secret whose trimmed length is below 16 with typed diagnostics", () => {
    let caught: unknown;
    try {
      readJobServerEnv({
        ...REQUIRED_ENV,
        AVA_JOB_SERVER_SECRET: "     too-short     ",
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(JobServerEnvError);
    expect(caught).toMatchObject({
      name: "JobServerEnvError",
      code: "invalid_job_server_env",
      variableNames: ["AVA_JOB_SERVER_SECRET"],
    });
    if (!(caught instanceof JobServerEnvError)) {
      throw new Error("expected a JobServerEnvError");
    }
    expect(caught.message).toContain("AVA_JOB_SERVER_SECRET");
    expect(caught.message).not.toContain("too-short");
  });

  it("rejects an idle exit delay above the 32-bit timer ceiling", () => {
    let caught: unknown;
    try {
      readJobServerEnv({
        ...REQUIRED_ENV,
        JOB_SERVER_IDLE_EXIT_MS: String(MAX_IDLE_EXIT_MS + 1),
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(JobServerEnvError);
    expect(caught).toMatchObject({
      name: "JobServerEnvError",
      code: "invalid_job_server_env",
      variableNames: ["JOB_SERVER_IDLE_EXIT_MS"],
    });
  });

  it("accepts the 32-bit timer ceiling and short local smoke values for idle exit", () => {
    expect(
      readJobServerEnv({
        ...REQUIRED_ENV,
        JOB_SERVER_IDLE_EXIT_MS: String(MAX_IDLE_EXIT_MS),
      }).idleExitMs,
    ).toBe(MAX_IDLE_EXIT_MS);
    expect(
      readJobServerEnv({
        ...REQUIRED_ENV,
        JOB_SERVER_IDLE_EXIT_MS: "1000",
      }).idleExitMs,
    ).toBe(1000);
  });
});
