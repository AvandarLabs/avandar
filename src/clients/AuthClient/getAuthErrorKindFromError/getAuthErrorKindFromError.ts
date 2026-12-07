import { CAPTCHA_FAILED_ERROR_CODE } from "@/lib/captcha/CaptchaUnavailableError";

/**
 * The auth failures the UI explains in its own translated words. Every other
 * auth error is shown as Supabase worded it.
 *
 * `getAuthErrorKindFromError` produces these, and the UI maps each one to a
 * translated message:
 *
 * - `disposable-email`: the sign-up hook rejected a disposable address.
 * - `captcha-failed`: the captcha token was rejected, or none was produced.
 */
export type AuthErrorKind = "disposable-email" | "captcha-failed";

/**
 * The message the sign-up hook returns for a disposable address. The same
 * literal is written in
 * `supabase/schemas/02.auth_hook__before_user_created.sql`, and the two must
 * stay identical.
 */
export const DISPOSABLE_EMAIL_ERROR_MARKER = "disposable_email_not_allowed";

/**
 * Gets the kind of an auth error that the UI explains in its own words, or
 * undefined for any other error. For example, a sign-up form calls it on a
 * failed sign-up to choose the message to show.
 *
 * It returns data instead of a message because this module is not a component
 * and cannot translate.
 */
export function getAuthErrorKindFromError(
  error: unknown,
): AuthErrorKind | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const errorCode = "code" in error ? error.code : undefined;
  const errorMessage = "message" in error ? error.message : undefined;
  if (errorCode === CAPTCHA_FAILED_ERROR_CODE) {
    return "captcha-failed";
  }
  if (
    typeof errorMessage === "string" &&
    errorMessage.includes(DISPOSABLE_EMAIL_ERROR_MARKER)
  ) {
    return "disposable-email";
  }
  return undefined;
}
