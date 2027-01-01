import { JobServerEnvError } from "@job-server/readJobServerEnv/JobServerEnvError";
import {
  DEFAULT_GEOAPIFY_BASE_URL,
  DEFAULT_GEOCODING_DAILY_LOOKUP_CEILING,
  MAX_IDLE_EXIT_MS,
  readJobServerEnv,
} from "@job-server/readJobServerEnv/readJobServerEnv";
import { describe, expect, it } from "vitest";

const REQUIRED_ENV = {
  SUPABASE_URL: "http://127.0.0.1:54321",
  SB_SECRET_KEY: "sb_secret_example",
  AVA_JOB_SERVER_SECRET: "example-shared-secret-0001",
};

function _readEnvError(
  environment: Readonly<Record<string, string | undefined>>,
): JobServerEnvError {
  let caught: unknown;
  try {
    readJobServerEnv(environment);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(JobServerEnvError);
  if (!(caught instanceof JobServerEnvError)) {
    throw new Error("Expected a JobServerEnvError");
  }
  return caught;
}

describe("readJobServerEnv", () => {
  it("reads every core and geocoding variable", () => {
    const env = readJobServerEnv({
      ...REQUIRED_ENV,
      PORT: "9000",
      JOB_SERVER_IDLE_EXIT_MS: "60000",
      GEOAPIFY_API_KEY: "geoapify-key-example",
      GEOAPIFY_BASE_URL: "http://127.0.0.1:9799",
      GEOCODING_DAILY_LOOKUP_CEILING: "4800",
    });

    expect(env).toEqual({
      port: 9000,
      supabaseUrl: "http://127.0.0.1:54321",
      supabaseSecretKey: "sb_secret_example",
      jobServerSecret: "example-shared-secret-0001",
      idleExitMs: 60_000,
      geoapifyApiKey: "geoapify-key-example",
      geoapifyBaseUrl: "http://127.0.0.1:9799",
      geocodingDailyLookupCeiling: 4_800,
    });
  });

  it("defaults port, idle exit, Geoapify base URL, daily ceiling, and omits absent API key", () => {
    const env = readJobServerEnv(REQUIRED_ENV);

    expect(env.port).toBe(8790);
    expect(env.idleExitMs).toBe(300_000);
    expect(env.geoapifyApiKey).toBeUndefined();
    expect(env.geoapifyBaseUrl).toBe(DEFAULT_GEOAPIFY_BASE_URL);
    expect(env.geoapifyBaseUrl).toBe("https://api.geoapify.com");
    expect(env.geocodingDailyLookupCeiling).toBe(
      DEFAULT_GEOCODING_DAILY_LOOKUP_CEILING,
    );
    expect(env.geocodingDailyLookupCeiling).toBe(2400);
  });

  it("treats a blank required value as missing", () => {
    expect(() => {
      return readJobServerEnv({ ...REQUIRED_ENV, SB_SECRET_KEY: "   " });
    }).toThrow("SB_SECRET_KEY");
  });

  it("treats blank optional geocoding values as absent without failing startup", () => {
    const env = readJobServerEnv({
      ...REQUIRED_ENV,
      GEOAPIFY_API_KEY: "   ",
      GEOAPIFY_BASE_URL: " \t ",
      GEOCODING_DAILY_LOOKUP_CEILING: "   ",
    });

    expect(env.geoapifyApiKey).toBeUndefined();
    expect(env.geoapifyBaseUrl).toBe("https://api.geoapify.com");
    expect(env.geocodingDailyLookupCeiling).toBe(2400);
  });

  it("names every missing or invalid variable without repeating its value", () => {
    const error = _readEnvError({
      AVA_JOB_SERVER_SECRET: "too-short",
      PORT: "not-a-port",
      GEOAPIFY_BASE_URL: "https://user:secret-pass@api.geoapify.com?key=leak",
      GEOCODING_DAILY_LOOKUP_CEILING: "2400.5",
    });

    expect(error.variableNames).toEqual([
      "AVA_JOB_SERVER_SECRET",
      "GEOAPIFY_BASE_URL",
      "GEOCODING_DAILY_LOOKUP_CEILING",
      "PORT",
      "SB_SECRET_KEY",
      "SUPABASE_URL",
    ]);
    expect(error.message).toContain(
      "AVA_JOB_SERVER_SECRET, GEOAPIFY_BASE_URL, GEOCODING_DAILY_LOOKUP_CEILING, PORT, SB_SECRET_KEY, SUPABASE_URL",
    );
    expect(error.message).not.toContain("too-short");
    expect(error.message).not.toContain("secret-pass");
    expect(error.message).not.toContain("leak");
    expect(error.message).not.toContain("2400.5");
  });

  it("trims surrounding whitespace from env values before validation", () => {
    const env = readJobServerEnv({
      SUPABASE_URL: "  http://127.0.0.1:54321  ",
      SB_SECRET_KEY: "  sb_secret_example  ",
      AVA_JOB_SERVER_SECRET: "  example-shared-secret-0001  ",
      PORT: "  9000  ",
      JOB_SERVER_IDLE_EXIT_MS: "  60000  ",
      GEOAPIFY_API_KEY: "  trimmed-geoapify-key  ",
      GEOAPIFY_BASE_URL: "  http://127.0.0.1:9799/stub  ",
      GEOCODING_DAILY_LOOKUP_CEILING: "  3600  ",
    });

    expect(env).toEqual({
      port: 9000,
      supabaseUrl: "http://127.0.0.1:54321",
      supabaseSecretKey: "sb_secret_example",
      jobServerSecret: "example-shared-secret-0001",
      idleExitMs: 60_000,
      geoapifyApiKey: "trimmed-geoapify-key",
      geoapifyBaseUrl: "http://127.0.0.1:9799/stub",
      geocodingDailyLookupCeiling: 3_600,
    });
  });

  it("rejects a whitespace-padded secret whose trimmed length is below 16 with typed diagnostics", () => {
    const error = _readEnvError({
      ...REQUIRED_ENV,
      AVA_JOB_SERVER_SECRET: "     too-short     ",
    });

    expect(error).toMatchObject({
      name: "JobServerEnvError",
      code: "invalid_job_server_env",
      variableNames: ["AVA_JOB_SERVER_SECRET"],
    });
    expect(error.message).toContain("AVA_JOB_SERVER_SECRET");
    expect(error.message).not.toContain("too-short");
  });

  it("rejects an idle exit delay above the 32-bit timer ceiling", () => {
    const error = _readEnvError({
      ...REQUIRED_ENV,
      JOB_SERVER_IDLE_EXIT_MS: String(MAX_IDLE_EXIT_MS + 1),
    });

    expect(error).toMatchObject({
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

  it("accepts trusted local HTTP and HTTPS overrides for GEOAPIFY_BASE_URL", () => {
    expect(
      readJobServerEnv({
        ...REQUIRED_ENV,
        GEOAPIFY_BASE_URL: "http://127.0.0.1:9799",
      }).geoapifyBaseUrl,
    ).toBe("http://127.0.0.1:9799");
    expect(
      readJobServerEnv({
        ...REQUIRED_ENV,
        GEOAPIFY_BASE_URL: "https://stub.internal.example/geoapify",
      }).geoapifyBaseUrl,
    ).toBe("https://stub.internal.example/geoapify");
  });

  it.each([
    ["non-URL text", "not-a-url-secret"],
    ["non-HTTP scheme", "ftp://stub.example/secret-path"],
    ["embedded credentials", "https://user:secret-token@api.geoapify.com"],
    ["empty authority credentials", "https://:@api.geoapify.com"],
    ["query string", "https://api.geoapify.com?apiKey=secret-query"],
    ["bare query marker", "https://api.geoapify.com?"],
    ["hash fragment", "https://api.geoapify.com#secret-fragment"],
    ["bare hash marker", "https://api.geoapify.com#"],
    ["embedded whitespace", "https://api.geoapify.com/path with spaces"],
  ])(
    "rejects GEOAPIFY_BASE_URL with %s without repeating the value",
    (_label, badUrl) => {
      const error = _readEnvError({
        ...REQUIRED_ENV,
        GEOAPIFY_BASE_URL: badUrl,
      });

      expect(error).toMatchObject({
        name: "JobServerEnvError",
        code: "invalid_job_server_env",
        variableNames: ["GEOAPIFY_BASE_URL"],
      });
      expect(error.message).not.toContain(badUrl);
      expect(error.message).not.toContain("secret");
    },
  );

  it.each([
    ["zero", "0"],
    ["negative integer", "-2400"],
    ["fractional number", "2400.5"],
    ["decimal zero suffix", "2400.0"],
    ["scientific notation", "1e3"],
    ["non-numeric text", "secret-ceiling"],
    ["NaN literal", "NaN"],
    ["Infinity literal", "Infinity"],
    ["overflow above 32-bit int", "2147483648"],
  ])(
    "rejects GEOCODING_DAILY_LOOKUP_CEILING when set to %s without repeating the value",
    (_label, badCeiling) => {
      const error = _readEnvError({
        ...REQUIRED_ENV,
        GEOCODING_DAILY_LOOKUP_CEILING: badCeiling,
      });

      expect(error).toMatchObject({
        name: "JobServerEnvError",
        code: "invalid_job_server_env",
        variableNames: ["GEOCODING_DAILY_LOOKUP_CEILING"],
      });
      expect(error.message).not.toContain(badCeiling);
      expect(error.message).not.toContain("secret");
    },
  );
});
