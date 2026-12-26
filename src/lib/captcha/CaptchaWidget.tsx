import { Turnstile } from "@marsidev/react-turnstile";
import { useCallback, useMemo } from "react";
import { CaptchaScriptState } from "@/lib/captcha/CaptchaScriptState";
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
   * True from a widget error until the next token arrives. While it is set,
   * `useCaptcha` fails submits at once.
   */
  isWidgetFailingRef: RefObject<boolean>;
};

/**
 * Renders the invisible Cloudflare Turnstile widget for `useCaptcha`, which is
 * its only caller. Tokens and errors go to the broker. A script that fails to
 * load, or a browser that does not support the widget, is recorded on the page
 * through `CaptchaScriptState`, so every form's submits fail at once.
 */
export function CaptchaWidget({
  siteKey,
  tokenBroker,
  turnstileRef,
  isWidgetFailingRef,
}: Readonly<Props>): ReactNode {
  const markScriptUnavailable = useCallback(() => {
    console.warn("Cloudflare Turnstile cannot run on this page.");
    CaptchaScriptState.markUnavailable();
    tokenBroker.reportFailure();
  }, [tokenBroker]);

  // The library lists this object in the effect that injects its script. A new
  // object on every render would run that effect again on every render until
  // the script tag exists, so the object is memoized.
  const scriptOptions = useMemo(() => {
    return { onError: markScriptUnavailable };
  }, [markScriptUnavailable]);

  // The size only hides the container, so the Cloudflare widget mode must be
  // Invisible. tabIndex -1 and aria-hidden keep the hidden challenge out of
  // keyboard focus and out of the accessibility tree.
  return (
    <Turnstile
      ref={turnstileRef}
      siteKey={siteKey}
      options={{ size: "invisible", tabIndex: -1 }}
      aria-hidden
      scriptOptions={scriptOptions}
      onUnsupported={markScriptUnavailable}
      onSuccess={(token) => {
        isWidgetFailingRef.current = false;
        tokenBroker.provideToken(token);
      }}
      onError={(errorCode) => {
        console.warn("Cloudflare Turnstile reported an error:", errorCode);
        isWidgetFailingRef.current = true;
        tokenBroker.reportFailure();
      }}
      onExpire={() => {
        tokenBroker.clearToken();
      }}
    />
  );
}
