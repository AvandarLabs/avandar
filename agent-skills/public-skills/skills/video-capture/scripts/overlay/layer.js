// In-page overlay for video-capture recordings: the shared layer and state.
//
// Injected with context.addInitScript, so it is rebuilt after every reload.
// lib/overlay-script.mjs joins the files in this folder into one IIFE that
// first declares VIDEO_CAPTURE_MODE ("showcase", "bug" or "pr") and inlines
// lib/placement.mjs, so chooseCaptionPlacement is in scope here. Everything is
// drawn in one fixed, pointer-events:none layer above the app, including its
// modal dialogs: the recorder captures it, and it never blocks a real click.
//
// The Node side calls window.__videoCapture.<method>(...) through
// page.evaluate. Captions and labels arrive as already-escaped HTML.

const ROOT_ID = "__video-capture";
const Z_INDEX = 2147483646;
const TONES = { problem: "#e03131", fine: "#2f9e44", info: "#1c7ed6" };
const IS_BUG_MODE = VIDEO_CAPTURE_MODE === "bug";

/** The style classes of every node, by mode. `pr` adds to showcase's look. */
const MODE_CLASSES = {
  showcase: "vc-showcase",
  bug: "vc-bug",
  pr: "vc-showcase vc-pr",
};

const STYLES = `
.vc-layer{display:block;position:fixed;inset:0;width:auto;height:auto;margin:0;border:0;padding:0;overflow:visible;background:none;pointer-events:none;color:#fff;font-size:16px;line-height:1.4;text-align:left;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
*{box-sizing:border-box}
.vc-caption{position:fixed;left:50%;transform:translateX(-50%);max-width:84%;text-align:center;transition:opacity .16s ease}
.vc-caption.vc-showcase{background:rgba(18,18,24,.74);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font-size:26px;font-weight:500;line-height:1.35;padding:12px 24px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);letter-spacing:.005em}
.vc-caption.vc-bug{background:rgba(17,17,17,.88);color:#fff;font-size:30px;font-weight:600;line-height:1.3;padding:14px 26px;border-radius:10px}
.vc-step{display:inline-block;margin-right:12px;border-radius:6px;padding:0 10px}
.vc-showcase .vc-step{background:rgba(255,255,255,.16);font-weight:600;font-size:.8em;vertical-align:.08em;padding:2px 10px;border-radius:999px}
.vc-bug .vc-step{background:#fab005;color:#111;font-weight:800}
.vc-caption.vc-pr{border:4px solid var(--vc-badge,transparent);background:rgba(18,18,24,.86)}
.vc-pr .vc-step{background:var(--vc-badge,rgba(255,255,255,.16));font-weight:700}
.vc-box{position:fixed;border-radius:10px;animation:vc-enter .28s ease-out both}
.vc-box.vc-bug{border:4px solid;box-shadow:0 0 0 4px rgba(255,255,255,.85)}
.vc-box.vc-showcase{border:3px solid;border-radius:12px}
.vc-label{position:fixed;color:#fff;font-weight:700;font-size:20px;line-height:1.2;padding:6px 12px;border-radius:8px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.3);animation:vc-enter .28s ease-out both}
.vc-label.vc-showcase{font-weight:600;font-size:18px;border-radius:999px;padding:6px 14px}
.vc-cursor{position:fixed;left:0;top:0;width:32px;height:32px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));will-change:transform}
.vc-cursor svg{display:block;transform-origin:4px 3px}
.vc-burst,.vc-burst-ring,.vc-ring{position:fixed;border-radius:50%}
.vc-burst{width:92px;height:92px;margin:-46px 0 0 -46px;background:radial-gradient(circle,rgba(255,214,10,.6) 0%,rgba(255,214,10,.3) 42%,rgba(255,214,10,0) 70%)}
.vc-burst-ring{width:72px;height:72px;margin:-36px 0 0 -36px;border:2px solid rgba(255,196,0,.8)}
.vc-ring{width:46px;height:46px;margin:-23px 0 0 -23px;border:4px solid #fab005;background:rgba(250,176,5,.35);box-shadow:0 0 0 4px rgba(255,255,255,.8)}
.vc-highlight{position:fixed;outline:3px solid #fab005;outline-offset:2px;background:rgba(250,176,5,.12);border-radius:4px;transition:opacity .3s}
.vc-card{position:fixed;inset:0;color:#fff;display:flex;flex-direction:column;justify-content:center;animation:vc-fade .4s ease-out both}
.vc-card.vc-bug{background:#0b1020;padding:0 110px;font-size:30px;line-height:1.45}
.vc-card.vc-bug h1{font-size:46px;margin:0 0 28px}
.vc-card.vc-bug table{border-collapse:collapse;width:100%}
.vc-card.vc-bug td{vertical-align:top;padding:12px 18px;border-top:1px solid #334}
.vc-card.vc-bug td:first-child{font-weight:800;width:170px}
.vc-card.vc-showcase{background:radial-gradient(120% 120% at 20% 10%,#23263a 0%,#11131c 60%);align-items:center;text-align:center;padding:0 140px;font-size:30px;line-height:1.5}
.vc-card.vc-showcase h1{font-size:54px;font-weight:700;letter-spacing:-.01em;margin:0 0 30px}
.vc-card.vc-showcase ul{list-style:none;padding:0;margin:0;text-align:left}
.vc-card.vc-showcase li{padding:8px 0 8px 44px;position:relative;color:#d9dbe6}
.vc-card.vc-showcase li::before{content:"";position:absolute;left:8px;top:22px;width:14px;height:14px;border-radius:50%;background:#ffd60a}
.vc-card.vc-showcase table{border-collapse:collapse;text-align:left}
.vc-card.vc-showcase td{padding:8px 18px;vertical-align:top}
.vc-card.vc-showcase td:first-child{font-weight:700}
.vc-zoom{position:fixed;background:#fff;border:4px solid;border-radius:12px;padding:10px;box-shadow:0 10px 30px rgba(0,0,0,.35);animation:vc-fade .3s ease-out both}
.vc-zoom-label{animation-name:vc-fade}
.vc-zoom-reset{all:initial;display:block}
@keyframes vc-enter{from{opacity:0;transform:scale(1.04)}to{opacity:1;transform:scale(1)}}
@keyframes vc-fade{from{opacity:0}to{opacity:1}}
`;

// The browser's own timers, kept from before the page or scene can replace the
// page's clock with one that is paused. Every overlay timer uses these.
const _requestBrowserFrame = requestAnimationFrame.bind(window);
const _setBrowserTimeout = setTimeout.bind(window);

let host = null;
let root = null;
let cursor = null;
let cursorPoint = null;
let currentCaption = null;
let hasDirectCaption = false;
let hasDirectCursor = false;
const focusRects = new Map();

/**
 * Returns the overlay layer, creating it if the page lost it. The layer lives
 * in a closed shadow root, so app CSS cannot restyle overlay chrome and
 * Playwright locators never match overlay captions or zooms.
 */
function _ensureRoot() {
  if (host && root && document.body && document.body.contains(host)) {
    return root;
  }
  host = document.createElement("div");
  host.id = ROOT_ID;
  host.style.cssText = `all:initial;position:fixed;inset:0;z-index:${Z_INDEX};pointer-events:none`;
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  root = document.createElement("div");
  root.className = "vc-layer";
  shadow.append(style, root);
  document.body.appendChild(host);
  // Again with each new layer: `document.open()` removes the listeners too.
  _watchTopLayer(window);
  _raiseLayer();
  cursor = null;
  return root;
}

/** Adds a styled node for the current mode to the overlay layer. */
function _createLayer({ className, styles = {}, html = "" }) {
  const node = document.createElement("div");
  node.className = `${className} ${MODE_CLASSES[VIDEO_CAPTURE_MODE]}`;
  Object.assign(node.style, styles);
  node.innerHTML = html;
  _ensureRoot().appendChild(node);
  return node;
}

function _tagNodes({ nodes, id }) {
  nodes.forEach((node) => {
    node.dataset.vc = id;
  });
}

/** Every tagged annotation node inside the closed shadow layer. */
function _getTaggedNodes() {
  return [..._ensureRoot().querySelectorAll("[data-vc]")];
}

/** Removes one annotation, and its focus rect, by id. */
function remove(id) {
  _getTaggedNodes()
    .filter((node) => node.dataset.vc === id)
    .forEach((node) => node.remove());
  focusRects.delete(id);
}

/**
 * Removes every annotation except the ids in `keep` (the caption by
 * default). Clears caption state when `"caption"` is dropped.
 */
function clear(keep = ["caption"]) {
  if (!keep.includes("caption")) {
    currentCaption = null;
    hasDirectCaption = true;
  }
  _getTaggedNodes()
    .filter((node) => !keep.includes(node.dataset.vc))
    .forEach((node) => node.remove());
  [...focusRects.keys()].forEach((id) => {
    if (!keep.includes(id)) {
      focusRects.delete(id);
    }
  });
}

/** Viewport rect of a DOM node, in the `{ x, y, width, height }` shape. */
function _toRect(node) {
  const rect = node.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/**
 * Starts from a located DOM element and climbs to the first ancestor at least
 * `minWidth` wide. Used to box or zoom a whole toast or badge when the scene
 * pointed at the text inside it.
 */
function _climbFromElement({ element, minWidth }) {
  let node = element;
  while (
    minWidth > 0 &&
    node &&
    node.parentElement &&
    node.getBoundingClientRect().width < minWidth
  ) {
    node = node.parentElement;
  }
  return node;
}
