// Watches a segment's browser context for page events the recording must
// react to: extra pages it would miss, and loads that reset the overlay.

/**
 * Logs every page the app opens besides the recorded one, for
 * `assertSinglePage` to report. Returns a function that stops watching.
 */
export function watchForExtraPages({ context, state }) {
  const onExtraPage = (extraPage) => {
    const entry = { url: extraPage.url() || "about:blank" };
    state.unexpectedPages.push(entry);
    extraPage.on("framenavigated", (frame) => {
      if (frame === extraPage.mainFrame() && frame.url()) {
        entry.url = frame.url();
      }
    });
  };
  context.on("page", onExtraPage);
  return () => {
    context.off("page", onExtraPage);
  };
}

/**
 * Throws when the app opened a popup or second tab, which the video would
 * silently leave out. Every segment helper calls it, so a scene fails at the
 * step that opened the page.
 */
export function assertSinglePage({ name, state }) {
  if (!state.unexpectedPages.length) {
    return;
  }
  const urls = state.unexpectedPages.map((entry) => entry.url).join(", ");
  throw new Error(
    `Segment "${name}" opened an unrecorded extra page (${urls}). Each segment records only its primary shot.page; navigate within shot.page or record the flow in another segment.`,
  );
}

/**
 * Keeps the caption and cursor a segment currently shows. Each `update` also
 * seeds them into every later document, because a reload or navigation starts
 * with an empty overlay. `createSegment` shares it with the segment's helpers.
 *
 * The seed is an init script rather than `sessionStorage`, which belongs to
 * the recorded app and is empty after a cross-origin navigation.
 */
export function createOverlayState(page) {
  let state = { caption: null, cursor: null };
  let version = 0;
  return {
    get: () => state,
    update: async (changes) => {
      state = { ...state, ...changes };
      version += 1;
      await page.addInitScript(
        (seed) => {
          // Every earlier seed runs too, in an order Playwright leaves open.
          const currentSeed = window.__videoCaptureSeed;
          const isNewer = !currentSeed || currentSeed.version < seed.version;
          if (window.top === window.self && isNewer) {
            window.__videoCaptureSeed = seed;
          }
        },
        { version, ...state },
      );
    },
  };
}

/**
 * Sends the current caption and cursor to every document once it has loaded,
 * which corrects a seed that changed while the page was loading. Returns a
 * function that stops doing so.
 */
export function syncOverlayAfterLoads({ page, overlayState }) {
  const onDomContentLoaded = () => {
    page
      .evaluate((nextOverlayState) => {
        window.__videoCapture?.syncState(nextOverlayState);
      }, overlayState.get())
      .catch(() => {
        // Ignore transient navigation or shutdown races.
      });
  };
  page.on("domcontentloaded", onDomContentLoaded);
  return () => {
    page.off("domcontentloaded", onDomContentLoaded);
  };
}
