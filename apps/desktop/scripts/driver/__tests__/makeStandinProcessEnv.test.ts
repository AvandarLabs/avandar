/*
 * Behavioral tests for the inputs that only a driver run may have, such as the
 * seed user of the local stack.
 */

import { describe, expect, it } from "vitest";
import { makeWdioConfig } from "../../../wdio.conf";
import { makeRunnerEnvFromOptions } from "../driverLifecycleHelpers";
import {
  DRIVER_FRONTEND_STANDIN_ENV,
  makeStandinProcessEnv,
} from "../makeStandinProcessEnv";

const RUN_INPUTS = {
  AVANDAR_DRIVER_SEED_EMAIL: "person@example.test",
  AVANDAR_DRIVER_SEED_PASSWORD: "dummy-password",
  AVANDAR_DRIVER_UPSTREAM_URL: "http://127.0.0.1:54321",
  AVANDAR_DRIVER_MAILBOX_URL: "http://127.0.0.1:54324",
  AVANDAR_DRIVER_EXPECT_CAPTCHA: "captcha-expected",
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

  it("stay out of the app that the run starts", () => {
    const runEnv = makeRunnerEnvFromOptions(RUNNER_OPTIONS);
    // The service starts the app with its own variables below these.
    const appEnv = {
      ...runEnv,
      ...makeWdioConfig(runEnv).services[0]?.[1].env,
    };

    const visibleInputs = Object.entries(RUN_INPUTS).filter(([, value]) => {
      return Object.values(appEnv).includes(value);
    });
    expect(visibleInputs).toEqual([]);
  });
});
