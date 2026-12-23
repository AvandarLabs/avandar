import { scrollToClickPoint } from "./click-point.mjs";
import { assertSinglePage } from "./page-guards.mjs";
import { getClickFocusRectFromTarget } from "./target.mjs";

const PRE_CLICK_SECONDS = 0.08;
// Holds past CLICK_PEAK_SECONDS (0.20 s) plus one 25 fps frame before calling
// locator.click(), so immediate full-page navigations cannot destroy the click
// effect before its review frame is sampled.
const CLICK_EFFECT_LEAD_SECONDS = 0.25;
const POST_CLICK_SECONDS = 0.3;
const CLICK_FOCUS_MS = 2500;

/**
 * Creates the function that glides the cursor to where a click on an element
 * would land, and returns that target.
 */
function _createPointAt({ name, viewport, callOverlay, state, overlayState }) {
  return async (locator, { position = null, ...options }) => {
    assertSinglePage({ name, state });
    const target = await scrollToClickPoint({
      ...options,
      locator,
      viewport,
      position,
    });
    const { rect, point } = target;
    const focusRect = getClickFocusRectFromTarget({ rect, point, position });
    await overlayState.update({ cursor: { x: point.x, y: point.y } });
    await callOverlay("focus", "click", focusRect, CLICK_FOCUS_MS);
    await callOverlay("moveCursor", point.x, point.y);
    return target;
  };
}

/**
 * Creates the helpers a scene uses to act on the app on camera: `moveTo`,
 * `click` and `type`. `createSegment` adds them to the segment.
 */
export function createPointerApi(dependencies) {
  const { name, page, now, callOverlay, state } = dependencies;
  const pointAt = _createPointAt(dependencies);
  const click = async (locator, options = {}) => {
    const { position, force, timeout } = options;
    const target = await pointAt(locator, { position, force, timeout });
    const { rect, point } = target;
    await page.waitForTimeout(PRE_CLICK_SECONDS * 1000);
    await callOverlay("clickEffect", point.x, point.y, rect);
    state.clicks.push({ seconds: now() });
    await page.waitForTimeout(CLICK_EFFECT_LEAD_SECONDS * 1000);
    await locator.click(
      target.position ? { ...options, position: target.position } : options,
    );
    await page.waitForTimeout(POST_CLICK_SECONDS * 1000);
    assertSinglePage({ name, state });
  };
  return {
    /** Glides the cursor onto an element without clicking it. */
    moveTo: async (locator, options = {}) => {
      await pointAt(locator, {
        position: options.position,
        canStayCovered: true,
      });
    },
    /** Glides the cursor to the element, plays the click effect, clicks. */
    click,
    /** Clicks a field, then types into it at a readable pace. */
    type: async (locator, text, { delayMs = 55 } = {}) => {
      await click(locator);
      await locator.pressSequentially(text, { delay: delayMs });
      assertSinglePage({ name, state });
    },
  };
}
