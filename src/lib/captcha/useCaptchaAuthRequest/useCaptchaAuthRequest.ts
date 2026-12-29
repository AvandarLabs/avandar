import { useState } from "react";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import type { AuthErrorKind } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import type { CaptchaController } from "@/lib/captcha/captcha.types";

/**
 * An auth failure that was not a captcha check: its kind, or undefined when the
 * app does not classify it, and the text the form shows for it.
 */
export type OtherAuthFailure = {
  kind: Exclude<AuthErrorKind, "captcha-failed"> | undefined;
  message: string;
};

/**
 * What an auth request gets from `useCaptchaAuthRequest`: the widget and token
 * wrapper from `useCaptcha`, plus a failed captcha check for the form's alert.
 */
export type CaptchaAuthRequestController = CaptchaController & {
  /** The text of a captcha check that did not pass, or undefined. */
  captchaErrorMessage: string | undefined;

  /** Clears `captchaErrorMessage`. The request calls it before each send. */
  clearCaptchaErrorMessage: () => void;

  /**
   * The auth request's error handler. A failed captcha check sets
   * `captchaErrorMessage`, and any other failure goes to `onOtherAuthError`.
   */
  onAuthError: (error: Error) => void;
};

/**
 * Gives an auth request its invisible captcha check, and shows a failed check
 * in the alert above the form's fields. For example, a sign-in request passes
 * an `onOtherAuthError` that sets every other failure on its password field.
 */
export function useCaptchaAuthRequest(
  onOtherAuthError: (failure: Readonly<OtherAuthFailure>) => void,
): CaptchaAuthRequestController {
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState<string>();

  return {
    captchaWidget,
    runWithCaptchaToken,
    captchaErrorMessage,
    clearCaptchaErrorMessage: () => {
      setCaptchaErrorMessage(undefined);
    },
    onAuthError: (error) => {
      const authErrorKind = getAuthErrorKindFromError(error);
      if (authErrorKind === "captcha-failed") {
        setCaptchaErrorMessage(authErrorToMessage(error));
        return;
      }
      onOtherAuthError({
        kind: authErrorKind,
        message: authErrorToMessage(error),
      });
    },
  };
}
