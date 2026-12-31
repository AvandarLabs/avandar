import { describe, expect, it } from "vitest";
import { getRedirectAfterSignIn } from "@/hooks/auth/getRedirectAfterSignIn/getRedirectAfterSignIn";

const DESKTOP_AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";

describe("getRedirectAfterSignIn", () => {
  it.each(["/signin", "/register", "/forgot-password"])(
    "returns the redirect of %s",
    (pathname) => {
      expect(
        getRedirectAfterSignIn({ pathname, redirect: DESKTOP_AUTHORIZE_PATH }),
      ).toBe(DESKTOP_AUTHORIZE_PATH);
    },
  );

  it.each(["//example.com", "/\\example.com", "https://example.com/"])(
    "refuses the foreign address %s",
    (redirect) => {
      expect(
        getRedirectAfterSignIn({ pathname: "/signin", redirect }),
      ).toBeUndefined();
    },
  );

  it("keeps a person with a reset link on the new password page", () => {
    expect(
      getRedirectAfterSignIn({
        pathname: "/update-password",
        redirect: DESKTOP_AUTHORIZE_PATH,
      }),
    ).toBeUndefined();
  });

  it("returns nothing for a page without a redirect", () => {
    expect(
      getRedirectAfterSignIn({ pathname: "/signin", redirect: null }),
    ).toBeUndefined();
  });
});
