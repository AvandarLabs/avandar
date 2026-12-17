import type { BrowserContext } from "@playwright/test";

/**
 * Every request for Cloudflare's Turnstile script and its resources. The stub
 * route and the live captcha spec both match it, so each knows which requests
 * belong to the captcha.
 */
export const TURNSTILE_URL_PATTERN = "https://challenges.cloudflare.com/**";

/**
 * Cloudflare's "always passes, invisible" test site key. The stub ignores it.
 * It is set so the app treats captcha as active, and so the third-party spec
 * that removes the stub gets a key the real script accepts on any hostname.
 */
export const E2E_TURNSTILE_SITE_KEY = "1x00000000000000000000BB";

/**
 * The token Cloudflare's test site keys produce. The stub hands out this same
 * token, so a spec can check for it.
 */
export const E2E_TURNSTILE_DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

/**
 * A stand-in for Cloudflare's script. It implements the part of the
 * `window.turnstile` API the app's widget uses, and answers every render and
 * reset with the dummy token on the next tick.
 *
 * The real script announces itself by calling the function named in its own
 * `onload` query parameter, so the stand-in does the same.
 */
const TURNSTILE_STUB_SCRIPT = `
(() => {
  const dummyToken = ${JSON.stringify(E2E_TURNSTILE_DUMMY_TOKEN)};
  const widgetOptionsById = new Map();
  let nextWidgetNumber = 0;

  const succeed = (widgetId) => {
    const widgetOptions = widgetOptionsById.get(widgetId);
    if (widgetOptions && typeof widgetOptions.callback === "function") {
      setTimeout(() => {
        widgetOptions.callback(dummyToken);
      }, 0);
    }
  };
  const succeedMatching = (widgetId) => {
    if (widgetOptionsById.has(widgetId)) {
      succeed(widgetId);
      return;
    }
    widgetOptionsById.forEach((_, knownWidgetId) => {
      succeed(knownWidgetId);
    });
  };

  window.turnstile = {
    render: (_container, widgetOptions) => {
      const widgetId = "stub-widget-" + nextWidgetNumber;
      nextWidgetNumber += 1;
      widgetOptionsById.set(widgetId, widgetOptions || {});
      succeed(widgetId);
      return widgetId;
    },
    execute: (widgetId) => {
      succeedMatching(widgetId);
    },
    reset: (widgetId) => {
      succeedMatching(widgetId);
    },
    remove: (widgetId) => {
      widgetOptionsById.delete(widgetId);
    },
    getResponse: () => {
      return dummyToken;
    },
    isExpired: () => {
      return false;
    },
    ready: (onReady) => {
      onReady();
    },
  };

  const ownScriptUrl = document.currentScript && document.currentScript.src;
  const onloadName = ownScriptUrl
    ? new URL(ownScriptUrl).searchParams.get("onload")
    : null;
  if (onloadName && typeof window[onloadName] === "function") {
    window[onloadName]();
  }
})();
`;

/**
 * Answers every Cloudflare Turnstile request with a local stand-in, so no
 * spec depends on Cloudflare. Installed by the shared `context` and
 * `freshBrowserPage` fixtures, and by any spec that builds its own context.
 *
 * The auth forms run an invisible captcha whenever a site key is set, which
 * only the captcha project's web server does (see `playwright.config.ts`).
 * Without this stub those specs would wait on a third-party host, and a
 * blocking job must not reach one. With it, they still run the app's captcha
 * code path.
 *
 * `signup-captcha-live.spec.ts` removes this route to talk to the real service
 * on a captcha-enabled stack.
 */
export async function stubTurnstileScript(
  context: BrowserContext,
): Promise<void> {
  await context.route(TURNSTILE_URL_PATTERN, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: TURNSTILE_STUB_SCRIPT,
    });
  });
}
