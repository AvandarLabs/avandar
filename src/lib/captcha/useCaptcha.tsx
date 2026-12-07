import { useCallback, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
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
 * `runWithCaptchaToken`. When the widget's script cannot load, submits fail at
 * once instead of waiting for the timeout.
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
  const isWidgetUnavailableRef = useRef(false);
  const [tokenBroker] = useState(() => {
    return createCaptchaTokenBroker(CAPTCHA_TOKEN_TIMEOUT_MS);
  });

  const runWithCaptchaToken: RunWithCaptchaToken = useCallback(
    async (run) => {
      if (siteKey === undefined) {
        return run(undefined);
      }
      // Once the script fails, the page never recovers. The broker forgets its
      // failure after each submit, so this flag fails later submits at once.
      if (isWidgetUnavailableRef.current) {
        throw new CaptchaUnavailableError();
      }
      // The reset runs after the request settles, so the widget is ready to
      // issue the next token, and a used token is never sent twice.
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
        isWidgetUnavailableRef={isWidgetUnavailableRef}
      />
    );

  return { captchaWidget, runWithCaptchaToken };
}
