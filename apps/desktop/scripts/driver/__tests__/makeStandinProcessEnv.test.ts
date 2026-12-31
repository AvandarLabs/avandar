/*
 * Behavioral tests for the inputs that only a driver run may have, such as the
 * seed user of the local stack.
 */

import { describe, expect, it } from "vitest";
import { makeRunnerEnvFromOptions } from "../driverLifecycleHelpers";
import {
  DRIVER_FRONTEND_STANDIN_ENV,
  makeStandinProcessEnv,
} from "../makeStandinProcessEnv";

const RUN_INPUTS = {
  AVANDAR_DRIVER_SEED_EMAIL: "person@example.test",
  AVANDAR_DRIVER_SEED_PASSWORD: "dummy-password",
  AVANDAR_DRIVER_UPSTREAM_URL: "http://127.0.0.1:54321",
};

const AMBIENT_ENV = {
  ...RUN_INPUTS,
  AVANDAR_DRIVER_SCENARIO: "slow-start",
};

const RUNNER_OPTIONS = {
  baseEnv: AMBIENT_ENV,
  binaryPath: "/tmp/app",
  port: 1,
  absoluteSpecPath: "/tmp/spec.ts",
  userDataDir: "/tmp/user",
  wdioLogDir: "/tmp/logs",
  evidenceDir: "/tmp/evidence",
  startTimeoutMs: 1,
  waitforTimeoutMs: 1,
  mochaTimeoutMs: 1,
};

describe("run-only driver inputs", () => {
  it("reach the run and no build", () => {
    const buildEnv = makeStandinProcessEnv(
      DRIVER_FRONTEND_STANDIN_ENV,
      AMBIENT_ENV,
    );
    const runEnv = makeRunnerEnvFromOptions(RUNNER_OPTIONS);

    Object.keys(RUN_INPUTS).forEach((name) => {
      expect(buildEnv).not.toHaveProperty(name);
    });
    expect(buildEnv.AVANDAR_DRIVER_SCENARIO).toBe("slow-start");
    expect(runEnv).toMatchObject(AMBIENT_ENV);
  });
});
