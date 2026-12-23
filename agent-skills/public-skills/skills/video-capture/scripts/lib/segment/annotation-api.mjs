import { buildCardHtml, escapeHtml } from "../markup.mjs";
import { callElementOverlay } from "./overlay-calls.mjs";
import { assertSinglePage } from "./page-guards.mjs";
import { scrollToTarget } from "./target.mjs";

const DEFAULT_TONE = { showcase: "info", bug: "problem", pr: "info" };

function _buildLabelHtml(label) {
  return label ? escapeHtml(label) : null;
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
  assertSinglePage({ name, state });
  const { side = "right", minWidth = 0, id = nextId("box") } = options;
  const tone = options.tone ?? DEFAULT_TONE[mode];
  const rect = await scrollToTarget({ locator, viewport });
  const payload = {
    id,
    label: _buildLabelHtml(label),
    tone,
    side,
    minWidth,
  };
  const result = await callElementOverlay({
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
  assertSinglePage({ name, state });
  const {
    at,
    label = null,
    scale = 3,
    minWidth = 0,
    id = nextId("zoom"),
  } = options;
  await scrollToTarget({ locator, viewport });
  const result = await callElementOverlay({
    page,
    locator,
    method: "zoomElement",
    payload: {
      id,
      x: at.x,
      y: at.y,
      scale,
      tone: options.tone ?? DEFAULT_TONE[mode],
      label: _buildLabelHtml(label),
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

/**
 * Creates a segment's `clear({ keep })` helper, which removes annotations
 * between beats. Dropping `"caption"` from `keep` also ends the logged
 * caption, so the SRT matches the screen, and calls `onCaptionClear`.
 */
export function createClearHandler({
  captionLog,
  callOverlay,
  onCaptionClear = null,
}) {
  return async ({ keep = ["caption"] } = {}) => {
    if (!keep.includes("caption")) {
      captionLog.close();
      await onCaptionClear?.();
      await callOverlay("caption", null, null, "bottom");
    }
    await callOverlay("clear", keep);
  };
}

/**
 * Creates the helpers a scene uses to draw over the app: `box`, `zoom`,
 * `remove`, `clear` and `card`. `createSegment` adds them to the segment.
 */
export function createAnnotationApi(dependencies) {
  const { name, state, callOverlay, captionLog, overlayState } = dependencies;
  const clearAnnotations = createClearHandler({
    captionLog,
    callOverlay,
    onCaptionClear: () => overlayState.update({ caption: null }),
  });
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
      assertSinglePage({ name, state });
      await callOverlay("remove", id);
    },
    /** Removes annotations. The caption stays unless `keep` drops it. */
    clear: async (options) => {
      assertSinglePage({ name, state });
      await clearAnnotations(options);
    },
    /** Covers the frame with a closing card: { title, rows?, points? }. */
    card: async (content) => {
      assertSinglePage({ name, state });
      captionLog.close();
      await overlayState.update({ caption: null });
      await callOverlay("clear", []);
      await callOverlay("caption", null, null, "bottom");
      await callOverlay("card", buildCardHtml(content));
    },
  };
}
