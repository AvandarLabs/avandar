import { describe, expect, it } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { TestProviders, renderHook } from "@/test-utils";

/**
 * Renders the hook inside the app's providers and returns its message
 * function.
 */
function _renderAuthErrorMessage(): (error: Error) => string {
  const { result } = renderHook(
    () => {
      return useAuthErrorMessage();
    },
    { wrapper: TestProviders },
  );
  return result.current;
}

describe("useAuthErrorMessage", () => {
  it("returns the permanent-address sentence for a disposable-domain rejection", () => {
    const authErrorToMessage = _renderAuthErrorMessage();

    expect(authErrorToMessage(new Error("disposable_email_not_allowed"))).toBe(
      "Please use a permanent email address. Temporary email services are not supported.",
    );
  });

  it("returns the captcha sentence for a captcha check that did not pass", () => {
    const authErrorToMessage = _renderAuthErrorMessage();

    expect(authErrorToMessage(new CaptchaUnavailableError())).toBe(
      "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.",
    );
  });

  it("keeps the message Supabase gave for any other error", () => {
    const authErrorToMessage = _renderAuthErrorMessage();

    expect(authErrorToMessage(new Error("Invalid login credentials"))).toBe(
      "Invalid login credentials",
    );
  });
});
