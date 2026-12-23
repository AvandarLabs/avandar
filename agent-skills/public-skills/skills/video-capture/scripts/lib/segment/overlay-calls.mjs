// Calls from the recorder into the overlay running inside the recorded page.

/** Playwright errors that mean a navigation replaced the page mid-call. */
const LOST_CONTEXT_PATTERN =
  /Execution context was destroyed|Cannot find context with specified id|Frame was detached/i;

async function _retryAfterNavigation({ page, run }) {
  try {
    return await run();
  } catch (error) {
    if (!LOST_CONTEXT_PATTERN.test(String(error))) {
      throw error;
    }
    // A navigation destroyed the page mid-call. Retry once it settles.
    await page.waitForLoadState("domcontentloaded");
    return run();
  }
}

/**
 * Creates the `callOverlay(method, ...args)` function a segment uses to draw
 * on `page`, for example to show a caption. A call survives one navigation.
 */
export function createOverlayCaller(page) {
  return (method, ...args) => {
    return _retryAfterNavigation({
      page,
      run: () => {
        return page.evaluate(
          ([name, values]) => {
            return window.__videoCapture[name](...values);
          },
          [method, args],
        );
      },
    });
  };
}

/**
 * Calls an overlay method that needs the located element itself, not only its
 * rect: `boxElement` for `shot.box()` and `zoomElement` for `shot.zoom()`.
 * Returns the rect it drew around. `handled` is false when the element is in
 * an iframe, which has no overlay of its own.
 */
export function callElementOverlay({ page, locator, method, payload }) {
  return _retryAfterNavigation({
    page,
    run: () => {
      return locator.evaluate(
        (element, [name, arg]) => {
          if (!window.__videoCapture) {
            return { handled: false, rect: null };
          }
          const rect = window.__videoCapture[name](element, arg);
          return { handled: true, rect: rect ?? null };
        },
        [method, payload],
      );
    },
  });
}
