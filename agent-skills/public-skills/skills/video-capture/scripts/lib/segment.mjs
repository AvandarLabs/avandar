// One recorded browser context: its page, its caption log, and the helpers a
// scene file calls (caption, click, box, zoom, card, gate, ...). Every helper
// is awaited in order, so the scene reads as the video's script.
import { mkdirSync } from "node:fs";
import { performance } from "node:perf_hooks";
import {
  buildCardHtml,
  captionToHtml,
  captionToPlainText,
  escapeHtml,
} from "./markup.mjs";
import {
  assertSafeName,
  assertSafeRealPath,
  resolveWithinDir,
} from "./paths.mjs";

/** Thrown when a gate finds the app in a state the captions do not claim. */
export class GateError extends Error {
  constructor(label, detail) {
    super(`Gate "${label}" failed${detail ? `: ${detail}` : ""}`);
    this.name = "GateError";
  }
}

/** Normalizes a gate check's return value to `{ ok, detail }`. */
export function toGateResult(result) {
  if (result !== null && typeof result === "object") {
    return { ok: result.ok === true, detail: result.detail ?? null };
  }
  return { ok: result === true, detail: null };
}

/**
 * Validates a viewport and rounds dimensions down to even integers so
 * Playwright's recorded WebM frame size matches the page viewport.
 */
export function normalizeViewport(viewport) {
  if (!viewport || typeof viewport !== "object") {
    throw new Error(
      "Viewport must be an object with numeric width and height (>= 2).",
    );
  }
  const { width, height } = viewport;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 2 ||
    height < 2
  ) {
    throw new Error(
      `Invalid viewport (${width}x${height}). Width and height must be finite numbers >= 2.`,
    );
  }
  return {
    width: Math.floor(width / 2) * 2,
    height: Math.floor(height / 2) * 2,
  };
}

/** Returns true when `rect` has positive size and intersects `viewport`. */
export function isRectInViewport({ rect, viewport }) {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.x + rect.width > 0 &&
    rect.y + rect.height > 0 &&
    rect.x < viewport.width &&
    rect.y < viewport.height
  );
}

const PRE_CLICK_SECONDS = 0.08;
// Holds past CLICK_PEAK_SECONDS (0.20 s) plus one 25 fps frame before calling
// locator.click(), so immediate full-page navigations cannot destroy the click
// effect before its review frame is sampled.
const CLICK_EFFECT_LEAD_SECONDS = 0.25;
const POST_CLICK_SECONDS = 0.3;
const CLICK_FOCUS_MS = 2500;
const POSITION_FOCUS_SIZE = 48;
const DEFAULT_TONE = { showcase: "info", bug: "problem" };

/**
 * Resolves a viewport point for an element rect, honoring Playwright's
 * `options.position` (relative to the element's padding-box top-left corner)
 * when passed and defaulting to the rect center otherwise.
 */
export function getTargetPoint({ rect, position = null, borderOffset = null }) {
  if (position) {
    return {
      x: rect.x + (borderOffset?.left ?? 0) + position.x,
      y: rect.y + (borderOffset?.top ?? 0) + position.y,
    };
  }
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/**
 * Returns the viewport focus rect a caption stays off during a click: the full
 * element rect by default, or a tight box around `point` when an explicit
 * `position` offset was requested (such as clicking inside a large canvas).
 */
export function getClickFocusRect({ rect, point, position = null }) {
  if (!position) {
    return rect;
  }
  const half = POSITION_FOCUS_SIZE / 2;
  return {
    x: point.x - half,
    y: point.y - half,
    width: POSITION_FOCUS_SIZE,
    height: POSITION_FOCUS_SIZE,
  };
}

/**
 * Builds the `shot.clear({ keep })` handler. When `"caption"` is not kept,
 * closes the active caption log and clears the overlay's persisted caption.
 */
export function createClearHandler({
  captionLog,
  callOverlay,
  onCaptionClear = null,
}) {
  return async ({ keep = ["caption"] } = {}) => {
    if (!keep.includes("caption")) {
      captionLog.close();
      onCaptionClear?.();
      await callOverlay("caption", null, null, "bottom");
    }
    await callOverlay("clear", keep);
  };
}

/** Playwright errors that mean a navigation replaced the page mid-call. */
const LOST_CONTEXT_PATTERN =
  /Execution context was destroyed|Cannot find context with specified id|Frame was detached/i;

async function _getRect(locator) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Nothing visible to point at for ${locator}`);
  }
  return rect;
}

async function _prepareTarget({ locator, viewport }) {
  await locator.scrollIntoViewIfNeeded();
  const rect = await _getRect(locator);
  if (!isRectInViewport({ rect, viewport })) {
    throw new Error(
      `Target for ${locator} is outside the visible viewport (${viewport.width}x${viewport.height}).`,
    );
  }
  return rect;
}

async function _getBorderOffset(locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      left: Number.parseFloat(style.borderLeftWidth) || 0,
      top: Number.parseFloat(style.borderTopWidth) || 0,
    };
  });
}

/** Escapes text that may hold app data. An empty value becomes null. */
function _escapeOptional(text) {
  return text ? escapeHtml(text) : null;
}

function _createOverlayCaller(page) {
  return async (method, ...args) => {
    const run = () => {
      return page.evaluate(
        ([name, values]) => {
          return window.__videoCapture[name](...values);
        },
        [method, args],
      );
    };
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
  };
}

async function _callElementOverlay({ page, locator, method, payload }) {
  const run = () => {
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
  };
  try {
    return await run();
  } catch (error) {
    if (!LOST_CONTEXT_PATTERN.test(String(error))) {
      throw error;
    }
    await page.waitForLoadState("domcontentloaded");
    return run();
  }
}

function _createCaptionLog(now) {
  const captions = [];
  let openCaption = null;
  const close = () => {
    if (openCaption) {
      captions.push({ ...openCaption, end: now() });
    }
    openCaption = null;
  };
  return {
    captions,
    /** Ends the open caption, then starts logging `text` if there is one. */
    open: (text, step) => {
      close();
      openCaption = text
        ? { start: now(), text: captionToPlainText(text, step) }
        : null;
    },
    /** Ends the open caption at the current time. */
    close,
  };
}

function _assertSinglePage({ name, state }) {
  if (!state.unexpectedPages.length) {
    return;
  }
  const urls = state.unexpectedPages.map((entry) => entry.url).join(", ");
  throw new Error(
    `Segment "${name}" opened an unrecorded extra page (${urls}). Each segment records only its primary shot.page; navigate within shot.page or record the flow in another segment.`,
  );
}

/**
 * Creates a recorded segment. The video clock starts when the page is
 * created, which is when `now()` reads 0.
 */
export async function createSegment({
  browser,
  name,
  mode,
  viewport,
  rawDir,
  shotsDir,
  overlayScript,
  contextOptions = {},
}) {
  const safeName = assertSafeName(name, "segment name");
  const resolvedViewport = normalizeViewport(
    contextOptions.viewport ?? viewport,
  );
  const context = await browser.newContext({
    ...contextOptions,
    viewport: resolvedViewport,
    recordVideo: { dir: rawDir, size: resolvedViewport },
  });
  await context.addInitScript({ content: overlayScript });
  const page = await context.newPage();
  const startedAt = performance.now();
  const now = () => (performance.now() - startedAt) / 1000;
  const state = {
    trimStart: 0,
    trimEnd: null,
    steps: [],
    marks: [],
    clicks: [],
    autoId: 0,
    unexpectedPages: [],
  };
  const overlayState = { caption: null, cursor: null };

  const onExtraPage = (extraPage) => {
    const entry = { url: extraPage.url() || "about:blank" };
    state.unexpectedPages.push(entry);
    extraPage.on("framenavigated", (frame) => {
      if (frame === extraPage.mainFrame() && frame.url()) {
        entry.url = frame.url();
      }
    });
  };
  const onDomContentLoaded = () => {
    const snapshot = {
      caption: overlayState.caption ? { ...overlayState.caption } : null,
      cursor: overlayState.cursor ? { ...overlayState.cursor } : null,
    };
    page
      .evaluate((nextState) => {
        window.__videoCapture?.syncState(nextState);
      }, snapshot)
      .catch(() => {
        // Ignore transient navigation or shutdown races.
      });
  };
  context.on("page", onExtraPage);
  page.on("domcontentloaded", onDomContentLoaded);
  const cleanupDom = () => {
    page.off("domcontentloaded", onDomContentLoaded);
  };
  const cleanupPageGuard = () => {
    context.off("page", onExtraPage);
  };

  mkdirSync(shotsDir, { recursive: true });
  return _createSegmentApi({
    name: safeName,
    mode,
    viewport: resolvedViewport,
    page,
    context,
    now,
    callOverlay: _createOverlayCaller(page),
    captionLog: _createCaptionLog(now),
    state,
    overlayState,
    rawDir,
    shotsDir,
    cleanupDom,
    cleanupPageGuard,
  });
}

function _createSegmentApi(dependencies) {
  const {
    name,
    mode,
    page,
    now,
    callOverlay,
    captionLog,
    state,
    overlayState,
  } = dependencies;
  const nextId = (prefix) => `${prefix}-${(state.autoId += 1)}`;
  let endPromise = null;
  return {
    name,
    mode,
    page,
    context: dependencies.context,
    /** Seconds elapsed on this segment's video clock. */
    now,
    /** Waits `seconds` of video time, so a caption or box stays readable. */
    hold: async (seconds) => {
      await page.waitForTimeout(seconds * 1000);
      _assertSinglePage({ name, state });
    },
    /** Marks where the final video starts. Everything before is cut. */
    start: () => {
      _assertSinglePage({ name, state });
      state.trimStart = now();
    },
    /** Shows a caption. `**bold**` is allowed. Anything else is escaped. */
    caption: async (text, { step = null, position = "bottom" } = {}) => {
      _assertSinglePage({ name, state });
      const html = text ? captionToHtml(text) : null;
      const escapedStep = _escapeOptional(step);
      captionLog.open(text, step);
      overlayState.caption = html
        ? { html, step: escapedStep, position }
        : null;
      await callOverlay("caption", html, escapedStep, position);
    },
    ..._createPointerApi(dependencies),
    ..._createAnnotationApi({ ...dependencies, nextId }),
    ..._createCheckApi(dependencies),
    /**
     * Closes the page, saves its recording and returns the segment's trims,
     * captions, gates, boxes and clicks. Safe to call more than once.
     */
    end: () => {
      endPromise ??= _endSegment(dependencies);
      return endPromise;
    },
  };
}

async function _endSegment({
  name,
  viewport,
  page,
  context,
  now,
  captionLog,
  state,
  rawDir,
  cleanupDom,
  cleanupPageGuard,
}) {
  cleanupDom();
  captionLog.close();
  state.trimEnd = state.trimEnd ?? now();
  const video = page.video();
  try {
    await context.close();
    _assertSinglePage({ name, state });
    const file = `${name}.webm`;
    const videoPath = resolveWithinDir({
      baseDir: rawDir,
      parts: [file],
      label: "segment video path",
    });
    assertSafeRealPath({
      baseDir: rawDir,
      targetPath: videoPath,
      label: "segment video path",
    });
    await video.saveAs(videoPath);
    return {
      name,
      file,
      viewport,
      trimStart: state.trimStart,
      trimEnd: state.trimEnd,
      captions: captionLog.captions,
      steps: state.steps,
      marks: state.marks,
      clicks: state.clicks,
    };
  } finally {
    cleanupPageGuard();
    await video.delete().catch(() => {});
  }
}

function _createPointerApi({
  name,
  viewport,
  page,
  now,
  callOverlay,
  state,
  overlayState,
}) {
  const pointAt = async (locator, position = null) => {
    _assertSinglePage({ name, state });
    const rect = await _prepareTarget({ locator, viewport });
    const borderOffset = position ? await _getBorderOffset(locator) : null;
    const point = getTargetPoint({ rect, position, borderOffset });
    const focusRect = getClickFocusRect({ rect, point, position });
    overlayState.cursor = { x: point.x, y: point.y };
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
    _assertSinglePage({ name, state });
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
      _assertSinglePage({ name, state });
    },
  };
}

function _createAnnotationApi(dependencies) {
  const { name, state, callOverlay, captionLog, overlayState } = dependencies;
  return {
    /** Boxes an element, with an optional label. Tones: problem, fine, info. */
    box: (locator, label = null, options = {}) => {
      return _drawBox({ ...dependencies, locator, label, options });
    },
    /** Shows a magnified copy of an element at `at` ({ x, y } in pixels). */
    zoom: (locator, options) => {
      return _drawZoom({ ...dependencies, locator, options });
    },
    /** Removes one annotation by the id box() or zoom() returned. */
    remove: async (id) => {
      _assertSinglePage({ name, state });
      await callOverlay("remove", id);
    },
    /** Removes annotations. The caption stays unless `keep` drops it. */
    clear: async (options) => {
      _assertSinglePage({ name, state });
      const handler = createClearHandler({
        captionLog,
        callOverlay,
        onCaptionClear: () => {
          overlayState.caption = null;
        },
      });
      await handler(options);
    },
    /** Covers the frame with a closing card: { title, rows?, points? }. */
    card: async (content) => {
      _assertSinglePage({ name, state });
      captionLog.close();
      overlayState.caption = null;
      await callOverlay("clear", []);
      await callOverlay("caption", null, null, "bottom");
      await callOverlay("card", buildCardHtml(content));
    },
  };
}

async function _drawBox({
  name,
  mode,
  viewport,
  page,
  now,
  callOverlay,
  state,
  nextId,
  locator,
  label,
  options,
}) {
  _assertSinglePage({ name, state });
  const { side = "right", minWidth = 0, id = nextId("box") } = options;
  const tone = options.tone ?? DEFAULT_TONE[mode];
  const rect = await _prepareTarget({ locator, viewport });
  const payload = {
    id,
    label: _escapeOptional(label),
    tone,
    side,
    minWidth,
  };
  const result = await _callElementOverlay({
    page,
    locator,
    method: "boxElement",
    payload,
  });
  if (!result.handled) {
    await callOverlay("box", { ...payload, rect });
  }
  state.marks.push({
    seconds: now(),
    id,
    label,
    tone,
    rect: result.rect ?? rect,
  });
  return id;
}

async function _drawZoom({
  name,
  mode,
  viewport,
  page,
  state,
  nextId,
  locator,
  options,
}) {
  _assertSinglePage({ name, state });
  const {
    at,
    label = null,
    scale = 3,
    minWidth = 0,
    id = nextId("zoom"),
  } = options;
  await _prepareTarget({ locator, viewport });
  const result = await _callElementOverlay({
    page,
    locator,
    method: "zoomElement",
    payload: {
      id,
      x: at.x,
      y: at.y,
      scale,
      tone: options.tone ?? DEFAULT_TONE[mode],
      label: _escapeOptional(label),
      minWidth,
    },
  });
  if (!result.handled) {
    throw new Error(
      "shot.zoom() only supports elements in the top-level document.",
    );
  }
  return id;
}

function _createCheckApi({ name, page, now, state, shotsDir }) {
  return {
    /**
     * Checks real app state. `check` returns a boolean, or `{ ok, detail }`
     * where `detail` says what it found. A failed gate fails the run, so no
     * video claims something the app did not do.
     */
    gate: async (label, check) => {
      _assertSinglePage({ name, state });
      const { ok, detail } = toGateResult(await check());
      _assertSinglePage({ name, state });
      state.steps.push({ seconds: now(), label, passed: ok, detail });
      const suffix = detail ? ` (${detail})` : "";
      console.log(
        `${name} ${now().toFixed(1).padStart(6)}s gate ${label}: ${ok ? "ok" : "FAILED"}${suffix}`,
      );
      if (!ok) {
        throw new GateError(label, detail);
      }
    },
    /** Saves a screenshot to the run's shots folder, for debugging. */
    snapshot: async (label) => {
      _assertSinglePage({ name, state });
      const safeLabel = assertSafeName(label, "snapshot label");
      const shotPath = resolveWithinDir({
        baseDir: shotsDir,
        parts: [`${name}-${safeLabel}.png`],
        label: "snapshot path",
      });
      assertSafeRealPath({
        baseDir: shotsDir,
        targetPath: shotPath,
        label: "snapshot path",
      });
      await page.screenshot({ path: shotPath });
    },
  };
}
