import type { ReactElement } from "react";

/**
 * Runs one auth request with a captcha token. For example, a sign-up form's
 * submit handler passes its registration call as `run`, so the call carries
 * the token from the browser check made for that submit.
 *
 * `run` receives the token, or undefined when captcha is inactive. When captcha
 * is active, the widget is reset once `run` settles, whatever the outcome, and
 * also when no token arrives, because a token can be verified only once.
 *
 * Rejects with `CaptchaUnavailableError`, without calling `run`, when the
 * widget is unavailable. That rejection resets nothing, because no token is
 * requested. A missing token rejects the same way, after the reset above.
 */
export type RunWithCaptchaToken = <Result>(
  run: (captchaToken: string | undefined) => Promise<Result>,
) => Promise<Result>;

/**
 * What an auth form gets from `useCaptcha`: the invisible widget it renders,
 * and the wrapper that attaches a token to its auth request.
 */
export type CaptchaController = {
  /**
   * The invisible Turnstile element the form renders. Undefined when captcha is
   * inactive, so nothing renders and no Cloudflare script loads.
   */
  captchaWidget: ReactElement | undefined;
  /** Runs an auth request with a token, or without one when captcha is off. */
  runWithCaptchaToken: RunWithCaptchaToken;
};
