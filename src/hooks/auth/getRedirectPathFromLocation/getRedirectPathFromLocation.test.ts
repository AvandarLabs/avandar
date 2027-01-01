import { describe, expect, it } from "vitest";
import { getRedirectPathFromLocation } from "@/hooks/auth/getRedirectPathFromLocation/getRedirectPathFromLocation";

const DESKTOP_AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";

describe("getRedirectPathFromLocation", () => {
  it.each(["/signin", "/register", "/forgot-password"])(
    "returns the redirect of %s",
    (pathname) => {
      expect(
        getRedirectPathFromLocation({
          pathname,
          redirect: DESKTOP_AUTHORIZE_PATH,
        }),
      ).toBe(DESKTOP_AUTHORIZE_PATH);
    },
  );

  it.each(["//example.com", "/\\example.com", "https://example.com/"])(
    "refuses the foreign address %s",
    (redirect) => {
      expect(
        getRedirectPathFromLocation({ pathname: "/signin", redirect }),
      ).toBeUndefined();
    },
  );

  it("keeps a person with a reset link on the new password page", () => {
    expect(
      getRedirectPathFromLocation({
        pathname: "/update-password",
        redirect: DESKTOP_AUTHORIZE_PATH,
      }),
    ).toBeUndefined();
  });

  it("returns nothing for a page without a redirect", () => {
    expect(
      getRedirectPathFromLocation({ pathname: "/signin", redirect: undefined }),
    ).toBeUndefined();
  });
});
