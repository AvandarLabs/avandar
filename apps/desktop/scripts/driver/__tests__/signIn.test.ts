/*
 * Tests that a failed step of a driver sign-in repeats nothing private, because
 * the driver saves the text of a failure as evidence. The whole sign-in needs
 * the packaged app: see `tests/browser-login.spec.ts`.
 */

import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { DRIVER_RUN_ENV } from "../driverEvidenceHelpers";
import { sanitizeDriverText } from "../sanitizeDriverText";
import {
  closeSignInPage,
  deliverLink,
  openSignInFromApp,
  openSignInPage,
  restoreSeedPassword,
  signInAsSeedUser,
} from "../signIn";
import { makeTempWorkspace } from "./releaseGuard.fixtures";
import type { Page } from "@playwright/test";

const LINK = "avandar-test://auth?code=one-time-code&state=secret-state";
const PRIVATE_TEXTS =
  /one-time-code|secret-state|seed-password-word|seed-person/;

/** Browsers load nothing from this port. */
const BLOCKED_ORIGIN = "http://127.0.0.1:9";

/** On a busy computer a browser can take long to start or to end. */
const BROWSER_TIMEOUT_MS = 30_000;

/** Everything that a report could print of the failure of `step`. */
async function _readFailure(step: Promise<unknown>): Promise<string> {
  const failure = await step.then(
    () => {
      return undefined;
    },
    (error: unknown) => {
      return error;
    },
  );
  expect(failure).toBeInstanceOf(Error);
  return JSON.stringify(failure, Object.getOwnPropertyNames(failure));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sanitizeDriverText", () => {
  it("hides the code and the state of a sign-in address", () => {
    const text = sanitizeDriverText(`could not open ${LINK}`);
    expect(text).toMatch(/could not open avandar-test:/);
    expect(text).not.toMatch(PRIVATE_TEXTS);
  });
});

describe("deliverLink", () => {
  it("fails without repeating the link", async () => {
    vi.stubEnv(
      DRIVER_RUN_ENV.binaryPath,
      join("/nonexistent", "Avandar.app/Contents/MacOS/avandar-desktop"),
    );
    const failure = await _readFailure(deliverLink({ link: LINK }));
    expect(failure).toMatch(/did not hand the link/);
    expect(failure).not.toMatch(PRIVATE_TEXTS);
  });
});

describe("steps on the web pages", () => {
  let firstPage: Page | undefined;

  /** Opens a new page with `html` in the browser of these tests. */
  const openPage = async (html: string): Promise<Page> => {
    const page = await firstPage?.context().browser()?.newPage();
    if (page === undefined) {
      throw new Error("The browser of these tests did not start");
    }
    page.setDefaultTimeout(300);
    await page.setContent(html);
    return page;
  };

  beforeAll(async () => {
    firstPage = await openSignInPage();
  }, BROWSER_TIMEOUT_MS);

  afterAll(async () => {
    if (firstPage) {
      await closeSignInPage(firstPage);
    }
  }, BROWSER_TIMEOUT_MS);

  it("fails without repeating the password when its field is disabled", async () => {
    vi.stubEnv("AVANDAR_DRIVER_SEED_EMAIL", "seed-person@example.invalid");
    vi.stubEnv("AVANDAR_DRIVER_SEED_PASSWORD", "seed-password-word");
    const failure = await _readFailure(
      signInAsSeedUser(
        await openPage(
          '<input name="email"><input name="password" disabled>',
        ),
      ),
    );
    expect(failure).toMatch(/did not sign the seed user in/);
    expect(failure).not.toMatch(PRIVATE_TEXTS);
  });

  it("fails without repeating the address of a sign-in page that does not open", async () => {
    const userDir = await makeTempWorkspace("avandar-sign-in-test-");
    vi.stubEnv(DRIVER_RUN_ENV.userDir, userDir);
    const driver = {
      $: () => {
        return {
          click: () => {
            return writeFile(
              join(userDir, "opened-address"),
              `${BLOCKED_ORIGIN}/auth/v1/oauth/authorize?state=secret-state`,
            );
          },
        };
      },
    };
    const failure = await _readFailure(
      openSignInFromApp({ driver, page: await openPage("") }),
    );
    await rm(userDir, { recursive: true, force: true });
    expect(failure).toMatch(/did not open the sign-in page/);
    expect(failure).not.toMatch(PRIVATE_TEXTS);
  });

  it("fails without repeating the password when it cannot be restored", async () => {
    vi.stubEnv("VITE_APP_URL", BLOCKED_ORIGIN);
    vi.stubEnv("AVANDAR_DRIVER_SEED_PASSWORD", "seed-password-word");
    const failure = await _readFailure(
      restoreSeedPassword(await openPage("")),
    );
    expect(failure).toMatch(/did not restore the password of the seed user/);
    expect(failure).not.toMatch(PRIVATE_TEXTS);
  });
});
