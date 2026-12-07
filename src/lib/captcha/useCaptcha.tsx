import { useCallback, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { CaptchaScriptState } from "@/lib/captcha/CaptchaScriptState";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { CaptchaWidget } from "@/lib/captcha/CaptchaWidget";
import { createCaptchaTokenBroker } from "@/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker";
import { getCaptchaSiteKeyFromEnvironment } from "@/lib/captcha/getCaptchaSiteKeyFromEnvironment/getCaptchaSiteKeyFromEnvironment";
import type {
  CaptchaController,
  RunWithCaptchaToken,
} from "@/lib/captcha/captcha.types";
import type { TurnstileInstance } from "@marsidev/react-turnstile";

/**
 * How long a submit waits for the browser check before giving up. The check
 * starts when the form mounts, so a token is normally ready long before this.
 */
const CAPTCHA_TOKEN_TIMEOUT_MS = 10_000;

/**
 * Gives an auth form an invisible Cloudflare Turnstile check. For example, a
 * sign-up form renders `captchaWidget` and wraps its registration call in
 * `runWithCaptchaToken`. Once the captcha script cannot load on the page,
 * submits on every form fail at once instead of waiting for the timeout.
 *
 * Captcha is active only when `VITE_TURNSTILE_SITE_KEY` is set and the app is
 * not in the desktop shell. When it is inactive, `captchaWidget` is undefined,
 * no script loads from Cloudflare, and `runWithCaptchaToken` passes undefined.
 */
export function useCaptcha(): CaptchaController {
  const siteKey = getCaptchaSiteKeyFromEnvironment({
    siteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
    isDesktop: isDesktop(),
  });
  const turnstileRef = useRef<TurnstileInstance | null>(null);
  const isWidgetFailingRef = useRef(false);
  const [tokenBroker] = useState(() => {
    return createCaptchaTokenBroker(CAPTCHA_TOKEN_TIMEOUT_MS);
  });

  const runWithCaptchaToken: RunWithCaptchaToken = useCallback(
    async (run) => {
      if (siteKey === undefined) {
        return run(undefined);
      }
      // Throws before the try, so the finally below never resets the widget.
      if (CaptchaScriptState.isUnavailable() || isWidgetFailingRef.current) {
        throw new CaptchaUnavailableError();
      }
      // The finally runs when run settles, and also when requestToken rejects
      // because no token arrived. Either way it drops any held token and resets
      // the widget, so the next submit waits for a fresh token.
      try {
        return await run(await tokenBroker.requestToken());
      } finally {
        tokenBroker.clearToken();
        turnstileRef.current?.reset();
      }
    },
    [siteKey, tokenBroker],
  );

  const captchaWidget =
    siteKey === undefined ? undefined : (
      <CaptchaWidget
        siteKey={siteKey}
        tokenBroker={tokenBroker}
        turnstileRef={turnstileRef}
        isWidgetFailingRef={isWidgetFailingRef}
      />
    );

  return { captchaWidget, runWithCaptchaToken };
}
