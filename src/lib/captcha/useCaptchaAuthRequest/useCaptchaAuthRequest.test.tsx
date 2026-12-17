import { describe, expect, it, vi } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { useCaptchaAuthRequest } from "@/lib/captcha/useCaptchaAuthRequest/useCaptchaAuthRequest";
import { act, renderHook, TestProviders } from "@/test-utils";
import type { CaptchaAuthRequestController } from "@/lib/captcha/useCaptchaAuthRequest/useCaptchaAuthRequest";

/**
 * Renders the hook inside the app's providers. Returns its live result and the
 * spy it passes every failure other than a captcha one.
 */
function _renderCaptchaAuthRequest(): {
  result: { current: CaptchaAuthRequestController };
  onOtherAuthError: ReturnType<typeof vi.fn>;
} {
  const onOtherAuthError = vi.fn();
  const { result } = renderHook(
    () => {
      return useCaptchaAuthRequest(onOtherAuthError);
    },
    { wrapper: TestProviders },
  );
  return { result, onOtherAuthError };
}

describe("useCaptchaAuthRequest", () => {
  it("shows a captcha failure as the captcha message and passes nothing on", () => {
    const { result, onOtherAuthError } = _renderCaptchaAuthRequest();

    act(() => {
      result.current.onAuthError(new CaptchaUnavailableError());
    });

    expect(result.current.captchaErrorMessage).toBe(
      "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.",
    );
    expect(onOtherAuthError).not.toHaveBeenCalled();
  });

  it("passes a rejected address on with its kind and translated message", () => {
    const { result, onOtherAuthError } = _renderCaptchaAuthRequest();

    act(() => {
      result.current.onAuthError(new Error("disposable_email_not_allowed"));
    });

    expect(onOtherAuthError).toHaveBeenCalledWith({
      kind: "disposable-email",
      message:
        "Please use a permanent email address. Temporary email services are not supported.",
    });
    expect(result.current.captchaErrorMessage).toBeUndefined();
  });

  it("passes an unclassified error on with no kind and Supabase's message", () => {
    const { result, onOtherAuthError } = _renderCaptchaAuthRequest();

    act(() => {
      result.current.onAuthError(new Error("Email rate limit exceeded"));
    });

    expect(onOtherAuthError).toHaveBeenCalledWith({
      kind: undefined,
      message: "Email rate limit exceeded",
    });
  });

  it("clears a shown captcha message", () => {
    const { result } = _renderCaptchaAuthRequest();
    act(() => {
      result.current.onAuthError(new CaptchaUnavailableError());
    });

    act(() => {
      result.current.clearCaptchaErrorMessage();
    });

    expect(result.current.captchaErrorMessage).toBeUndefined();
  });
});
