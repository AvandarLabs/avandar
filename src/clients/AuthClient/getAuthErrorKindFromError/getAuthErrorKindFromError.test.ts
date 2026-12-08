import { AuthApiError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { getAuthErrorKindFromError } from "./getAuthErrorKindFromError";

describe("getAuthErrorKindFromError", () => {
  it("classifies the sign-up hook's rejection as a disposable email", () => {
    // The shape Supabase Auth returns for the hook's rejection: the hook's
    // message verbatim, and a generic error code.
    const hookRejection = new AuthApiError(
      "disposable_email_not_allowed",
      400,
      "unknown",
    );

    expect(getAuthErrorKindFromError(hookRejection)).toBe("disposable-email");
  });

  it("classifies a rejected captcha token as a captcha failure", () => {
    const captchaRejection = new AuthApiError(
      "captcha protection: request disallowed (no captcha_token found)",
      400,
      "captcha_failed",
    );

    expect(getAuthErrorKindFromError(captchaRejection)).toBe("captcha-failed");
  });

  it("classifies a missing browser token as a captcha failure", () => {
    expect(getAuthErrorKindFromError(new CaptchaUnavailableError())).toBe(
      "captcha-failed",
    );
  });

  it("leaves an unrelated auth error unclassified", () => {
    const invalidCredentials = new AuthApiError(
      "Invalid login credentials",
      400,
      "invalid_credentials",
    );

    expect(getAuthErrorKindFromError(invalidCredentials)).toBeUndefined();
  });

  it("leaves a value that is not an error object unclassified", () => {
    expect(
      getAuthErrorKindFromError("disposable_email_not_allowed"),
    ).toBeUndefined();
  });
});
