// One recorded browser context: its page, its caption log, and the helpers a
// scene file calls (caption, click, box, zoom, card, gate, ...). Every helper
// is awaited in order, so the scene reads as the video's script.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import {
  buildCardHtml,
  captionToHtml,
  captionToPlainText,
  escapeHtml,
} from "./markup.mjs";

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
    return { ok: Boolean(result.ok), detail: result.detail ?? null };
  }
  return { ok: Boolean(result), detail: null };
}

const POST_CLICK_SECONDS = 0.45;
const PRE_CLICK_SECONDS = 0.12;
const CLICK_FOCUS_MS = 2500;
const POSITION_FOCUS_SIZE = 48;
const DEFAULT_TONE = { showcase: "info", bug: "problem" };

/**
 * Resolves a viewport point for an element rect, honoring Playwright's
 * `options.position` (relative to the element's top-left corner) when passed
 * and defaulting to the rect center otherwise.
 */
export function getTargetPoint({ rect, position = null }) {
  if (position) {
    return { x: rect.x + position.x, y: rect.y + position.y };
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
export function createClearHandler({ captionLog, callOverlay }) {
  return async ({ keep = ["caption"] } = {}) => {
    if (!keep.includes("caption")) {
      captionLog.close();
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
  const context = await browser.newContext({
    viewport,
    ...contextOptions,
    recordVideo: { dir: rawDir, size: viewport },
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
  };
  mkdirSync(shotsDir, { recursive: true });
  return _createSegmentApi({
    name,
    mode,
    page,
    context,
    now,
    callOverlay: _createOverlayCaller(page),
    captionLog: _createCaptionLog(now),
    state,
    rawDir,
    shotsDir,
  });
}

function _createSegmentApi(dependencies) {
  const { name, mode, page, now, callOverlay, captionLog, state } =
    dependencies;
  const nextId = (prefix) => `${prefix}-${(state.autoId += 1)}`;
  return {
    name,
    mode,
    page,
    context: dependencies.context,
    /** Seconds elapsed on this segment's video clock. */
    now,
    /** Waits `seconds` of video time, so a caption or box stays readable. */
    hold: (seconds) => page.waitForTimeout(seconds * 1000),
    /** Marks where the final video starts. Everything before is cut. */
    start: () => {
      state.trimStart = now();
    },
    /** Shows a caption. `**bold**` is allowed. Anything else is escaped. */
    caption: async (text, { step = null, position = "bottom" } = {}) => {
      captionLog.open(text, step);
      await callOverlay(
        "caption",
        text ? captionToHtml(text) : null,
        _escapeOptional(step),
        position,
      );
    },
    ..._createPointerApi(dependencies),
    ..._createAnnotationApi({ ...dependencies, nextId }),
    ..._createCheckApi(dependencies),
    /**
     * Closes the page, saves its recording and returns the segment's trims,
     * captions, gates, boxes and clicks. Call it last.
     */
    end: () => _endSegment(dependencies),
  };
}

async function _endSegment({
  name,
  page,
  context,
  now,
  captionLog,
  state,
  rawDir,
}) {
  captionLog.close();
  state.trimEnd = state.trimEnd ?? now();
  const video = page.video();
  await context.close();
  const file = `${name}.webm`;
  await video.saveAs(join(rawDir, file));
  await video.delete();
  return {
    name,
    file,
    trimStart: state.trimStart,
    trimEnd: state.trimEnd,
    captions: captionLog.captions,
    steps: state.steps,
    marks: state.marks,
    clicks: state.clicks,
  };
}

function _createPointerApi({ page, now, callOverlay, state }) {
  const pointAt = async (locator, position = null) => {
    await locator.scrollIntoViewIfNeeded();
    const rect = await _getRect(locator);
    const point = getTargetPoint({ rect, position });
    const focusRect = getClickFocusRect({ rect, point, position });
    await callOverlay("focus", "click", focusRect, CLICK_FOCUS_MS);
    await callOverlay("moveCursor", point.x, point.y);
    return { rect, point };
  };
  const click = async (locator, options = {}) => {
    const { rect, point } = await pointAt(locator, options.position ?? null);
    await page.waitForTimeout(PRE_CLICK_SECONDS * 1000);
    state.clicks.push({ seconds: now() });
    await callOverlay("clickEffect", point.x, point.y, rect);
    await locator.click(options);
    await page.waitForTimeout(POST_CLICK_SECONDS * 1000);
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
    },
  };
}

function _createAnnotationApi(dependencies) {
  const { callOverlay, captionLog } = dependencies;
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
    remove: (id) => callOverlay("remove", id),
    /** Removes annotations. The caption stays unless `keep` drops it. */
    clear: createClearHandler({ captionLog, callOverlay }),
    /** Covers the frame with a closing card: { title, rows?, points? }. */
    card: async (content) => {
      captionLog.close();
      await callOverlay("clear", []);
      await callOverlay("caption", null, null, "bottom");
      await callOverlay("card", buildCardHtml(content));
    },
  };
}

async function _drawBox({
  mode,
  now,
  callOverlay,
  state,
  nextId,
  locator,
  label,
  options,
}) {
  const { side = "right", minWidth = 0, id = nextId("box") } = options;
  const tone = options.tone ?? DEFAULT_TONE[mode];
  const rect = await _getRect(locator);
  state.marks.push({ seconds: now(), id, label, tone, rect });
  await callOverlay("box", {
    id,
    rect,
    label: _escapeOptional(label),
    tone,
    side,
    minWidth,
  });
  return id;
}

async function _drawZoom({ mode, callOverlay, nextId, locator, options }) {
  const {
    at,
    label = null,
    scale = 3,
    minWidth = 0,
    id = nextId("zoom"),
  } = options;
  const rect = await _getRect(locator);
  await callOverlay("zoom", {
    id,
    rect,
    x: at.x,
    y: at.y,
    scale,
    tone: options.tone ?? DEFAULT_TONE[mode],
    label: _escapeOptional(label),
    minWidth,
  });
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
      const { ok, detail } = toGateResult(await check());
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
      await page.screenshot({ path: join(shotsDir, `${name}-${label}.png`) });
    },
  };
}
