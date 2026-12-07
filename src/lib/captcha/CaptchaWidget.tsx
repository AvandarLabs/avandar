import { Turnstile } from "@marsidev/react-turnstile";
import { useCallback, useMemo } from "react";
import type { CaptchaTokenBroker } from "@/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import type { ReactNode, RefObject } from "react";

type Props = {
  /** The Turnstile site key, from `VITE_TURNSTILE_SITE_KEY`. */
  siteKey: string;
  /** Receives the tokens and the failures that the widget reports. */
  tokenBroker: CaptchaTokenBroker;
  /** Lets `useCaptcha` reset the widget after each submit. */
  turnstileRef: RefObject<TurnstileInstance | null>;
  /**
   * Set to true once the widget cannot load on this page. The hook then fails
   * later submits at once.
   */
  isWidgetUnavailableRef: RefObject<boolean>;
};

/**
 * Renders the invisible Cloudflare Turnstile widget for `useCaptcha`, which is
 * its only caller. Tokens and errors go to the broker. A script that fails to
 * load, or a browser that does not support the widget, marks the page's
 * captcha as unavailable.
 */
export function CaptchaWidget({
  siteKey,
  tokenBroker,
  turnstileRef,
  isWidgetUnavailableRef,
}: Readonly<Props>): ReactNode {
  const markWidgetUnavailable = useCallback(() => {
    console.warn("Cloudflare Turnstile cannot run on this page.");
    isWidgetUnavailableRef.current = true;
    tokenBroker.reportFailure();
  }, [isWidgetUnavailableRef, tokenBroker]);

  // The library re-runs its script effect whenever this object changes, so the
  // object is memoized to keep one stable script load per page.
  const scriptOptions = useMemo(() => {
    return { onError: markWidgetUnavailable };
  }, [markWidgetUnavailable]);

  // The invisible size only hides the container, so the widget mode set in
  // Cloudflare must be Invisible. tabIndex -1 keeps the hidden challenge out of
  // keyboard focus.
  return (
    <Turnstile
      ref={turnstileRef}
      siteKey={siteKey}
      options={{ size: "invisible", tabIndex: -1 }}
      scriptOptions={scriptOptions}
      onUnsupported={markWidgetUnavailable}
      onSuccess={(token) => {
        tokenBroker.provideToken(token);
      }}
      onError={(errorCode) => {
        console.warn("Cloudflare Turnstile reported an error:", errorCode);
        tokenBroker.reportFailure();
      }}
      onExpire={() => {
        tokenBroker.clearToken();
      }}
    />
  );
}
