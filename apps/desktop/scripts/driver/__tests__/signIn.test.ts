/*
 * Tests how the driver hands a sign-in link to the app. The rest of the sign-in
 * needs the packaged app: see `tests/browser-login.spec.ts`.
 */

import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DRIVER_RUN_ENV } from "../driverEvidenceHelpers";
import { deliverLink } from "../signIn";

const LINK = "avandar-test://auth?code=one-time-code&state=secret-state";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("deliverLink", () => {
  it("fails without repeating the link", async () => {
    vi.stubEnv(
      DRIVER_RUN_ENV.binaryPath,
      join("/nonexistent", "Avandar.app/Contents/MacOS/avandar-desktop"),
    );
    const failure = await deliverLink({ link: LINK }).catch(
      (error: unknown) => {
        return error;
      },
    );
    expect(failure).toBeInstanceOf(Error);
    expect(JSON.stringify(failure, Object.getOwnPropertyNames(failure))).toMatch(
      /did not hand the link/,
    );
    expect(
      JSON.stringify(failure, Object.getOwnPropertyNames(failure)),
    ).not.toMatch(/one-time-code|secret-state/);
  });
});
