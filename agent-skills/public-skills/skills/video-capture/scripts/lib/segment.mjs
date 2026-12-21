// One recorded browser context: its page, its caption log, and the helpers a
// scene file calls (caption, click, box, zoom, card, gate, ...). Every helper
// is awaited in order, so the scene reads as the video's script.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { buildCardHtml, captionToHtml, captionToPlainText } from "./markup.mjs";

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
const DEFAULT_TONE = { showcase: "info", bug: "problem" };

async function getRect(locator) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Nothing visible to point at for ${locator}`);
  }
  return rect;
}

function createOverlayCaller(page) {
  return async function callOverlay(method, ...args) {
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
      // A navigation can destroy the context mid-call; retry once it settles.
      await page.waitForLoadState("domcontentloaded");
      return run();
    }
  };
}

function createCaptionLog(now) {
  const captions = [];
  let openCaption = null;
  return {
    captions,
    open(text, step) {
      this.close();
      openCaption = text
        ? { start: now(), text: captionToPlainText(text, step) }
        : null;
    },
    close() {
      if (openCaption) {
        captions.push({ ...openCaption, end: now() });
      }
      openCaption = null;
    },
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
  const callOverlay = createOverlayCaller(page);
  const captionLog = createCaptionLog(now);
  const state = {
    trimStart: 0,
    trimEnd: null,
    steps: [],
    marks: [],
    clicks: [],
    autoId: 0,
  };
  mkdirSync(shotsDir, { recursive: true });
  return createSegmentApi({
    name,
    mode,
    page,
    context,
    now,
    callOverlay,
    captionLog,
    state,
    rawDir,
    shotsDir,
  });
}

function createSegmentApi(deps) {
  const { name, mode, page, now, callOverlay, captionLog, state } = deps;
  const nextId = (prefix) => `${prefix}-${(state.autoId += 1)}`;
  const hold = (seconds) => page.waitForTimeout(seconds * 1000);
  return {
    name,
    mode,
    page,
    context: deps.context,
    now,
    hold,
    /** Marks where the final video starts; everything before is cut. */
    start() {
      state.trimStart = now();
    },
    /** Shows a caption. `**bold**` is allowed; anything else is escaped. */
    async caption(text, { step = null, position = "bottom" } = {}) {
      captionLog.open(text, step);
      await callOverlay(
        "caption",
        text ? captionToHtml(text) : null,
        step,
        position,
      );
    },
    ...createPointerApi(deps),
    ...createAnnotationApi({ ...deps, nextId }),
    ...createCheckApi(deps),
    async end() {
      captionLog.close();
      state.trimEnd = state.trimEnd ?? now();
      const video = page.video();
      await deps.context.close();
      const file = `${name}.webm`;
      await video.saveAs(join(deps.rawDir, file));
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
    },
  };
}

function createPointerApi({ page, now, callOverlay, state }) {
  async function pointAt(locator) {
    await locator.scrollIntoViewIfNeeded();
    const rect = await getRect(locator);
    const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    await callOverlay("focus", "click", rect, CLICK_FOCUS_MS);
    await callOverlay("moveCursor", point.x, point.y);
    return { rect, point };
  }
  return {
    /** Glides the cursor onto an element without clicking it. */
    async moveTo(locator) {
      await pointAt(locator);
    },
    /** Glides the cursor to the element, plays the click effect, clicks. */
    async click(locator, options = {}) {
      const { rect, point } = await pointAt(locator);
      await page.waitForTimeout(PRE_CLICK_SECONDS * 1000);
      state.clicks.push({ t: now() });
      await callOverlay("clickEffect", point.x, point.y, rect);
      await locator.click(options);
      await page.waitForTimeout(POST_CLICK_SECONDS * 1000);
    },
    /** Clicks a field, then types into it at a readable pace. */
    async type(locator, text, { delayMs = 55 } = {}) {
      await this.click(locator);
      await locator.pressSequentially(text, { delay: delayMs });
    },
  };
}

function createAnnotationApi({
  mode,
  now,
  callOverlay,
  captionLog,
  state,
  nextId,
}) {
  const toneFor = (tone) => tone ?? DEFAULT_TONE[mode];
  return {
    /** Boxes an element, with an optional label. Tones: problem, fine, info. */
    async box(
      locator,
      label = null,
      { tone, side = "right", minWidth = 0, id = nextId("box") } = {},
    ) {
      const rect = await getRect(locator);
      state.marks.push({ t: now(), id, label, tone: toneFor(tone), rect });
      await callOverlay("box", {
        id,
        rect,
        label,
        tone: toneFor(tone),
        side,
        minWidth,
      });
      return id;
    },
    /** Shows a magnified copy of an element at `at` ({ x, y } in pixels). */
    async zoom(
      locator,
      { at, label = null, scale = 3, tone, minWidth = 0, id = nextId("zoom") },
    ) {
      const rect = await getRect(locator);
      await callOverlay("zoom", {
        id,
        rect,
        x: at.x,
        y: at.y,
        scale,
        tone: toneFor(tone),
        label,
        minWidth,
      });
      return id;
    },
    /** Removes one annotation by the id box() or zoom() returned. */
    remove: (id) => callOverlay("remove", id),
    /** Removes annotations; the caption stays unless `keep` drops it. */
    clear: ({ keep = ["caption"] } = {}) => callOverlay("clear", keep),
    /** Covers the frame with a closing card: { title, rows?, points? }. */
    async card(content) {
      captionLog.close();
      await callOverlay("clear", []);
      await callOverlay("caption", null, null, "bottom");
      await callOverlay("card", buildCardHtml(content));
    },
  };
}

function createCheckApi({ name, page, now, state, shotsDir }) {
  return {
    /**
     * Checks real app state. `check` returns a boolean, or `{ ok, detail }`
     * where `detail` says what it found. A failed gate fails the run, so no
     * video claims something the app did not do.
     */
    async gate(label, check) {
      const { ok, detail } = toGateResult(await check());
      state.steps.push({ t: now(), label, passed: ok, detail });
      const suffix = detail ? ` (${detail})` : "";
      console.log(
        `${name} ${now().toFixed(1).padStart(6)}s gate ${label}: ${ok ? "ok" : "FAILED"}${suffix}`,
      );
      if (!ok) {
        throw new GateError(label, detail);
      }
    },
    /** Saves a screenshot to the run's shots folder, for debugging. */
    async snapshot(label) {
      await page.screenshot({ path: join(shotsDir, `${name}-${label}.png`) });
    },
  };
}
