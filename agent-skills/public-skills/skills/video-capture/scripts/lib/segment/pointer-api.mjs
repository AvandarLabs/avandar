import { assertSinglePage } from "./page-guards.mjs";
import {
  getClickFocusRectFromTarget,
  getTargetPointFromRect,
  scrollToTarget,
} from "./target.mjs";

const PRE_CLICK_SECONDS = 0.08;
// Holds past CLICK_PEAK_SECONDS (0.20 s) plus one 25 fps frame before calling
// locator.click(), so immediate full-page navigations cannot destroy the click
// effect before its review frame is sampled.
const CLICK_EFFECT_LEAD_SECONDS = 0.25;
const POST_CLICK_SECONDS = 0.3;
const CLICK_FOCUS_MS = 2500;

function _getBorderOffset(locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      left: Number.parseFloat(style.borderLeftWidth) || 0,
      top: Number.parseFloat(style.borderTopWidth) || 0,
    };
  });
}

/**
 * Creates the helpers a scene uses to act on the app on camera: `moveTo`,
 * `click` and `type`. `createSegment` adds them to the segment.
 */
export function createPointerApi({
  name,
  viewport,
  page,
  now,
  callOverlay,
  state,
  overlayState,
}) {
  const pointAt = async (locator, position = null) => {
    assertSinglePage({ name, state });
    const rect = await scrollToTarget({ locator, viewport });
    const borderOffset = position ? await _getBorderOffset(locator) : null;
    const point = getTargetPointFromRect({ rect, position, borderOffset });
    const focusRect = getClickFocusRectFromTarget({ rect, point, position });
    await overlayState.update({ cursor: { x: point.x, y: point.y } });
    await callOverlay("focus", "click", focusRect, CLICK_FOCUS_MS);
    await callOverlay("moveCursor", point.x, point.y);
    return { rect, point };
  };
  const click = async (locator, options = {}) => {
    const { rect, point } = await pointAt(locator, options.position ?? null);
    await page.waitForTimeout(PRE_CLICK_SECONDS * 1000);
    await callOverlay("clickEffect", point.x, point.y, rect);
    state.clicks.push({ seconds: now() });
    await page.waitForTimeout(CLICK_EFFECT_LEAD_SECONDS * 1000);
    await locator.click(options);
    await page.waitForTimeout(POST_CLICK_SECONDS * 1000);
    assertSinglePage({ name, state });
  };
  return {
    /** Glides the cursor onto an element without clicking it. */
    moveTo: async (locator, options = {}) => {
      await pointAt(locator, options.position ?? null);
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
