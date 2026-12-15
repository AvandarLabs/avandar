/** The error code Supabase Auth returns when it rejects a captcha token. */
export const CAPTCHA_FAILED_ERROR_CODE = "captcha_failed";

/**
 * Thrown when the browser check produced no token: the captcha script was
 * blocked, it reported an error, or it did not answer in time.
 *
 * It carries the same code Supabase Auth uses for a rejected token, so both
 * failures are classified and shown to the user the same way.
 */
export class CaptchaUnavailableError extends Error {
  readonly code = CAPTCHA_FAILED_ERROR_CODE;

  constructor() {
    super("The captcha check did not produce a token.");
    this.name = "CaptchaUnavailableError";
  }
}
