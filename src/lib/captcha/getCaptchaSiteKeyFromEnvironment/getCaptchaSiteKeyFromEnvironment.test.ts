import { describe, expect, it } from "vitest";
import { getCaptchaSiteKeyFromEnvironment } from "./getCaptchaSiteKeyFromEnvironment";

describe("getCaptchaSiteKeyFromEnvironment", () => {
  it("returns the site key when one is configured on the web", () => {
    expect(
      getCaptchaSiteKeyFromEnvironment({
        siteKey: " site-key ",
        isDesktop: false,
      }),
    ).toBe("site-key");
  });

  it("returns undefined when no site key is configured", () => {
    expect(
      getCaptchaSiteKeyFromEnvironment({
        siteKey: undefined,
        isDesktop: false,
      }),
    ).toBeUndefined();
  });

  it("returns undefined for a blank site key", () => {
    expect(
      getCaptchaSiteKeyFromEnvironment({ siteKey: "   ", isDesktop: false }),
    ).toBeUndefined();
  });

  it("returns undefined in the desktop shell even with a site key", () => {
    expect(
      getCaptchaSiteKeyFromEnvironment({
        siteKey: "site-key",
        isDesktop: true,
      }),
    ).toBeUndefined();
  });
});
