import { mkdirSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { captionToHtml, escapeHtml } from "../markup.mjs";
import {
  assertSafeName,
  assertSafeRealPath,
  getPathWithinDir,
} from "../paths.mjs";
import { createAnnotationApi } from "./annotation-api.mjs";
import { createCaptionLog } from "./caption-log.mjs";
import { createCheckApi } from "./check-api.mjs";
import { createOverlayCaller } from "./overlay-calls.mjs";
import {
  assertSinglePage,
  createOverlayState,
  syncOverlayAfterLoads,
  watchForExtraPages,
} from "./page-guards.mjs";
import { createPointerApi } from "./pointer-api.mjs";
import { normalizeViewport } from "./viewport.mjs";

/** The segment's own log: its trims, and what the scene did and when. */
function _createSegmentState() {
  return {
    trimStart: 0,
    trimEnd: null,
    steps: [],
    marks: [],
    clicks: [],
    autoId: 0,
    unexpectedPages: [],
  };
}

async function _openRecordedPage({
  browser,
  viewport,
  rawDir,
  overlayScript,
  contextOptions,
}) {
  const context = await browser.newContext({
    ...contextOptions,
    viewport,
    recordVideo: { dir: rawDir, size: viewport },
  });
  await context.addInitScript({ content: overlayScript });
  const page = await context.newPage();
  return { context, page };
}

/**
 * Creates a recorded segment: one browser context, its page, and the helpers a
 * scene file calls on it (caption, click, box, zoom, card, gate, ...). Every
 * helper is awaited in order, so the scene reads as the video's script. The
 * video clock starts when the page is created, which is when `now()` reads 0.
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
  const segmentViewport = normalizeViewport(
    contextOptions.viewport ?? viewport,
  );
  const { context, page } = await _openRecordedPage({
    browser,
    viewport: segmentViewport,
    rawDir,
    overlayScript,
    contextOptions,
  });
  const startedAt = performance.now();
  const now = () => (performance.now() - startedAt) / 1000;
  const state = _createSegmentState();
  const overlayState = createOverlayState(page);
  const stopPageWatch = watchForExtraPages({ context, state });
  const stopOverlaySync = syncOverlayAfterLoads({ page, overlayState });
  mkdirSync(shotsDir, { recursive: true });
  return _createSegmentApi({
    name: safeName,
    mode,
    viewport: segmentViewport,
    page,
    context,
    now,
    callOverlay: createOverlayCaller(page),
    captionLog: createCaptionLog(now),
    state,
    overlayState,
    rawDir,
    shotsDir,
    stopPageWatch,
    stopOverlaySync,
  });
}

function _createSegmentApi(dependencies) {
  const { name, mode, page, context, now, state } = dependencies;
  const nextId = (prefix) => `${prefix}-${(state.autoId += 1)}`;
  let endPromise = null;
  return {
    name,
    mode,
    page,
    context,
    /** Seconds elapsed on this segment's video clock. */
    now,
    ..._createTimingApi(dependencies),
    ...createPointerApi(dependencies),
    ...createAnnotationApi({ ...dependencies, nextId }),
    ...createCheckApi(dependencies),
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

function _createTimingApi({
  name,
  page,
  now,
  callOverlay,
  captionLog,
  state,
  overlayState,
}) {
  return {
    /** Waits `seconds` of video time, so a caption or box stays readable. */
    hold: async (seconds) => {
      await page.waitForTimeout(seconds * 1000);
      assertSinglePage({ name, state });
    },
    /** Marks where the final video starts. Everything before is cut. */
    start: () => {
      assertSinglePage({ name, state });
      state.trimStart = now();
    },
    /** Shows a caption. `**bold**` is allowed. Anything else is escaped. */
    caption: async (text, { step = null, position = "bottom" } = {}) => {
      assertSinglePage({ name, state });
      const html = text ? captionToHtml(text) : null;
      const stepHtml = step ? escapeHtml(step) : null;
      captionLog.open(text, step);
      await overlayState.update({
        caption: html ? { html, step: stepHtml, position } : null,
      });
      await callOverlay("caption", html, stepHtml, position);
    },
  };
}

function _getSegmentVideoPath({ rawDir, file }) {
  return assertSafeRealPath({
    baseDir: rawDir,
    targetPath: getPathWithinDir({
      baseDir: rawDir,
      parts: [file],
      label: "segment video path",
    }),
    label: "segment video path",
  });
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
  stopPageWatch,
  stopOverlaySync,
}) {
  stopOverlaySync();
  captionLog.close();
  state.trimEnd = state.trimEnd ?? now();
  const video = page.video();
  try {
    await context.close();
    assertSinglePage({ name, state });
    const file = `${name}.webm`;
    await video.saveAs(_getSegmentVideoPath({ rawDir, file }));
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
    stopPageWatch();
    await video.delete().catch(() => {});
  }
}
