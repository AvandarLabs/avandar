/*
 * Behavioral tests for the inputs that only a driver run may have: the seed
 * user of the local stack and the address behind the relay of its spec.
 */

import { describe, expect, it } from "vitest";
import { makeRunnerEnvFromOptions } from "../driverLifecycleHelpers";
import { isRelayUpstreamUrl } from "../makeDriverServiceEnv";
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

const RELAY_ADDRESSES: ReadonlyArray<readonly [string, boolean]> = [
  ["http://127.0.0.1:54321", true],
  ["http://127.0.0.1:54321/", true],
  ["http://localhost:54321", true],
  ["http://[::1]:54321", false],
  ["http://127.0.0.1", false],
  ["http://example.test:54321", false],
  ["https://project.example.test", false],
  ["http://127.0.0.1.example.test:54321", false],
  ["http://x@127.0.0.1:54321", false],
  ["http://127.0.0.1:54321/auth", false],
  ["ftp://127.0.0.1:54321", false],
  ["127.0.0.1:54321", false],
  ["", false],
];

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

  it.each(RELAY_ADDRESSES)(
    "lets the relay forward to %j: %s",
    (address, isAccepted) => {
      expect(isRelayUpstreamUrl(address)).toBe(isAccepted);
    },
  );
});
