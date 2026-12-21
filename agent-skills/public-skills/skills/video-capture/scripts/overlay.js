// In-page overlay for video-capture recordings.
//
// Injected with context.addInitScript, so it is rebuilt after every reload.
// lib/overlay-script.mjs wraps this file in an IIFE that first declares
// VIDEO_CAPTURE_MODE ("showcase" or "bug") and inlines lib/placement.mjs, so
// chooseCaptionPlacement is in scope here. Everything is drawn in one fixed,
// pointer-events:none layer above the app: the recorder captures it, and it
// never blocks a real click.
//
// The Node side calls window.__videoCapture.<method>(...) through
// page.evaluate. Captions arrive as already-escaped HTML.

const ROOT_ID = "__video-capture";
const Z_INDEX = 2147483646;
const STORAGE_KEY = "__video-capture-state";
const TONES = { problem: "#e03131", fine: "#2f9e44", info: "#1c7ed6" };
const IS_BUG_MODE = VIDEO_CAPTURE_MODE === "bug";

const STYLES = `
.vc-layer{position:fixed;inset:0;pointer-events:none;color:#fff;font-size:16px;line-height:1.4;text-align:left;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
*{box-sizing:border-box}
.vc-caption{position:fixed;left:50%;transform:translateX(-50%);max-width:84%;text-align:center;transition:opacity .16s ease}
.vc-caption.vc-showcase{background:rgba(18,18,24,.74);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font-size:26px;font-weight:500;line-height:1.35;padding:12px 24px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);letter-spacing:.005em}
.vc-caption.vc-bug{background:rgba(17,17,17,.88);color:#fff;font-size:30px;font-weight:600;line-height:1.3;padding:14px 26px;border-radius:10px}
.vc-step{display:inline-block;margin-right:12px;border-radius:6px;padding:0 10px}
.vc-showcase .vc-step{background:rgba(255,255,255,.16);font-weight:600;font-size:.8em;vertical-align:.08em;padding:2px 10px;border-radius:999px}
.vc-bug .vc-step{background:#fab005;color:#111;font-weight:800}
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
@keyframes vc-enter{from{opacity:0;transform:scale(1.04)}to{opacity:1;transform:scale(1)}}
@keyframes vc-fade{from{opacity:0}to{opacity:1}}
`;

const CURSOR_SVG =
  '<svg viewBox="0 0 24 24" width="32" height="32"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';

let host = null;
let root = null;
let cursor = null;
let cursorPoint = null;
let currentCaption = null;
const focusRects = new Map();

function readState() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function writeState(patch) {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...readState(), ...patch }),
    );
  } catch {
    // Storage can be unavailable (sandboxed frames); the overlay still works.
  }
}

/**
 * Returns the overlay layer, creating it if the page lost it. The layer lives
 * in a shadow root, so the app's CSS (a global `li` or `h1` rule) can never
 * restyle a caption or card.
 */
function ensureRoot() {
  if (host && root && document.body && document.body.contains(host)) {
    return root;
  }
  host = document.createElement("div");
  host.id = ROOT_ID;
  host.style.cssText = `all:initial;position:fixed;inset:0;z-index:${Z_INDEX};pointer-events:none`;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  root = document.createElement("div");
  root.className = "vc-layer";
  shadow.append(style, root);
  document.body.appendChild(host);
  cursor = null;
  return root;
}

function createLayer(className, styles = {}, html = "") {
  const node = document.createElement("div");
  node.className = `${className} vc-${VIDEO_CAPTURE_MODE}`;
  Object.assign(node.style, styles);
  node.innerHTML = html;
  ensureRoot().appendChild(node);
  return node;
}

function tag(nodes, id) {
  nodes.forEach((node) => {
    node.dataset.vc = id;
  });
}

/** Every tagged annotation node, in the shadow layer and the page. */
function getTaggedNodes() {
  return [
    ...ensureRoot().querySelectorAll("[data-vc]"),
    ...document.querySelectorAll("[data-vc]"),
  ];
}

function remove(id) {
  getTaggedNodes()
    .filter((node) => node.dataset.vc === id)
    .forEach((node) => node.remove());
  focusRects.delete(id);
}

/** Removes every annotation except the ids in `keep` (the caption by default). */
function clear(keep = ["caption"]) {
  getTaggedNodes()
    .filter((node) => !keep.includes(node.dataset.vc))
    .forEach((node) => node.remove());
  [...focusRects.keys()].forEach((id) => {
    if (!keep.includes(id)) {
      focusRects.delete(id);
    }
  });
}

/** Viewport rect of a DOM node, in the `{ x, y, width, height }` shape. */
function toRect(node) {
  const rect = node.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/**
 * The app element under a rect's center, climbing to the first ancestor at
 * least `minWidth` wide. Used to box a whole toast or badge when the scene
 * pointed at the text inside it.
 */
function climb(rect, minWidth) {
  ensureRoot();
  host.style.display = "none";
  let node = document.elementFromPoint(
    rect.x + rect.width / 2,
    rect.y + rect.height / 2,
  );
  host.style.display = "";
  while (
    node &&
    node.parentElement &&
    node.getBoundingClientRect().width < minWidth
  ) {
    node = node.parentElement;
  }
  return node;
}

// ---------- captions ----------

function placeCaption(captionNode, preferred) {
  const placement = chooseCaptionPlacement({
    captionSize: {
      width: captionNode.offsetWidth,
      height: captionNode.offsetHeight,
    },
    viewport: { width: innerWidth, height: innerHeight },
    focusRects: [...focusRects.values()].map((entry) => entry.rect),
    preferred,
  });
  return placement;
}

function applyPlacement(captionNode, placement, animate) {
  const setEdge = () => {
    captionNode.style.top = placement === "top" ? `${CAPTION_MARGIN}px` : "";
    captionNode.style.bottom = placement === "top" ? "" : `${CAPTION_MARGIN}px`;
    captionNode.dataset.placement = placement;
    captionNode.style.opacity = "1";
  };
  if (!animate || captionNode.dataset.placement === placement) {
    setEdge();
    return;
  }
  captionNode.style.opacity = "0";
  setTimeout(setEdge, 160);
}

function renderCaption(animate) {
  remove("caption");
  if (!currentCaption) {
    return;
  }
  const { html, step, position } = currentCaption;
  const badge = step ? `<span class="vc-step">${step}</span>` : "";
  const node = createLayer("vc-caption", {}, `${badge}${html}`);
  tag([node], "caption");
  applyPlacement(node, placeCaption(node, position), animate);
}

/** Shows a caption (escaped HTML), or hides it when `html` is empty. */
function caption(html, step = null, position = "bottom") {
  currentCaption = html ? { html, step, position } : null;
  writeState({ caption: currentCaption });
  renderCaption(false);
}

/** Moves the caption to the other edge only if it now covers a focused rect. */
function reflowCaption() {
  const node = ensureRoot().querySelector('[data-vc="caption"]');
  if (!node || !currentCaption) {
    return;
  }
  const placement = placeCaption(node, currentCaption.position);
  if (placement !== node.dataset.placement) {
    applyPlacement(node, placement, true);
  }
}

/** Marks a rect the caption must stay off, for `ttlMs` or until removed. */
function focus(id, rect, ttlMs = 0) {
  const token = Symbol(id);
  focusRects.set(id, { rect, token });
  reflowCaption();
  if (ttlMs > 0) {
    setTimeout(() => {
      if (focusRects.get(id)?.token === token) {
        focusRects.delete(id);
      }
    }, ttlMs);
  }
}

// ---------- boxes and zooms ----------

function labelPosition(side, rect, pad, labelWidth, labelHeight) {
  const positions = {
    right: [
      rect.x + rect.width + pad + 14,
      rect.y + rect.height / 2 - labelHeight / 2,
    ],
    left: [
      rect.x - pad - 14 - labelWidth,
      rect.y + rect.height / 2 - labelHeight / 2,
    ],
    top: [rect.x, rect.y - pad - 12 - labelHeight],
    bottom: [rect.x, rect.y + rect.height + pad + 12],
  };
  const [x, y] = positions[side] ?? positions.right;
  return {
    x: Math.max(8, Math.min(innerWidth - labelWidth - 8, x)),
    y: Math.max(8, Math.min(innerHeight - labelHeight - 8, y)),
  };
}

/** Draws a box around a rect with an optional label on one side. */
function box({ id, rect, label, tone, side = "right", minWidth = 0 }) {
  remove(id);
  const target = minWidth ? toRect(climb(rect, minWidth)) : rect;
  const pad = 6;
  const color = TONES[tone] ?? TONES.info;
  const frame = createLayer("vc-box", {
    left: `${target.x - pad}px`,
    top: `${target.y - pad}px`,
    width: `${target.width + pad * 2}px`,
    height: `${target.height + pad * 2}px`,
    borderColor: color,
    boxShadow: IS_BUG_MODE ? "" : `0 0 0 6px ${color}2e`,
  });
  const nodes = [frame];
  let focusRect = toRect(frame);
  if (label) {
    const labelNode = createLayer("vc-label", { background: color }, label);
    const at = labelPosition(
      side,
      target,
      pad,
      labelNode.offsetWidth,
      labelNode.offsetHeight,
    );
    Object.assign(labelNode.style, { left: `${at.x}px`, top: `${at.y}px` });
    nodes.push(labelNode);
    focusRect = unionRect(focusRect, toRect(labelNode));
  }
  tag(nodes, id);
  focus(id, focusRect);
}

function unionRect(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/**
 * Copies `target` at its exact rendered size, then scales it. Text styles are
 * copied because the clone leaves its parent (a flex row blockifies a span,
 * a parent sets the font), and a sub-pixel of lost width wraps the text.
 */
function cloneAtScale(target, scale) {
  const clone = target.cloneNode(true);
  const computed = getComputedStyle(target);
  const { width, height } = target.getBoundingClientRect();
  Object.assign(clone.style, {
    display: computed.display === "inline" ? "inline-block" : computed.display,
    boxSizing: "border-box",
    width: `${width}px`,
    margin: "0",
    color: computed.color,
    fontFamily: computed.fontFamily,
    fontSize: computed.fontSize,
    fontWeight: computed.fontWeight,
    letterSpacing: computed.letterSpacing,
    lineHeight: computed.lineHeight,
    whiteSpace: computed.whiteSpace,
  });
  const scaled = document.createElement("div");
  Object.assign(scaled.style, {
    transform: `scale(${scale})`,
    transformOrigin: "top left",
    width: `${width + 1}px`,
    height: `${height}px`,
  });
  scaled.appendChild(clone);
  const sizer = document.createElement("div");
  Object.assign(sizer.style, {
    width: `${(width + 1) * scale}px`,
    height: `${height * scale}px`,
  });
  sizer.appendChild(scaled);
  return sizer;
}

/**
 * A zoom's frame lives in the page, not the shadow layer, so the cloned app
 * element keeps the app's CSS. Only inline styles are used on the frame.
 */
function createZoomFrame(x, y, color) {
  const frame = document.createElement("div");
  frame.style.cssText =
    `position:fixed;left:${x}px;top:${y}px;z-index:${Z_INDEX};` +
    `pointer-events:none;background:#fff;border:4px solid ${color};` +
    "border-radius:12px;padding:10px;box-shadow:0 10px 30px rgba(0,0,0,.35)";
  document.body.appendChild(frame);
  frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  return frame;
}

/** Shows a magnified copy of the element at `rect`, placed at (x, y). */
function zoom({ id, rect, x, y, scale = 3, tone, label, minWidth = 0 }) {
  remove(id);
  const target = climb(rect, minWidth);
  if (!target) {
    return;
  }
  const color = TONES[tone] ?? TONES.info;
  const frame = createZoomFrame(x, y, color);
  frame.appendChild(cloneAtScale(target, scale));
  const nodes = [frame];
  let focusRect = toRect(frame);
  if (label) {
    const labelNode = createLayer(
      "vc-label",
      { background: color, left: `${x}px`, top: `${y - 44}px` },
      label,
    );
    nodes.push(labelNode);
    focusRect = unionRect(focusRect, toRect(labelNode));
  }
  tag(nodes, id);
  focus(id, focusRect);
}

// ---------- cursor and clicks ----------

function defaultCursorPoint() {
  return {
    x: Math.round(innerWidth * 0.62),
    y: Math.round(innerHeight * 0.58),
  };
}

function placeCursorNode(point) {
  cursor.style.transform = `translate(${point.x - 4}px, ${point.y - 3}px)`;
}

function ensureCursor() {
  if (cursor && ensureRoot().contains(cursor)) {
    return cursor;
  }
  // Untagged on purpose: clear() must never remove the cursor.
  cursor = createLayer("vc-cursor", {}, CURSOR_SVG);
  cursorPoint = cursorPoint ?? readState().cursor ?? defaultCursorPoint();
  placeCursorNode(cursorPoint);
  return cursor;
}

function getGlideMs(distance) {
  return Math.round(Math.max(450, Math.min(1100, 280 + distance * 0.55)));
}

/**
 * Glides the cursor to (x, y) along a slight arc, like a hand on a mouse.
 * Resolves when it arrives, so the real click happens under the cursor.
 */
function moveCursor(x, y) {
  ensureCursor();
  const from = cursorPoint;
  const distance = Math.hypot(x - from.x, y - from.y);
  cursorPoint = { x, y };
  writeState({ cursor: cursorPoint });
  if (distance < 2) {
    placeCursorNode(cursorPoint);
    return Promise.resolve();
  }
  const bend = Math.min(80, distance * 0.12);
  const midX = (from.x + x) / 2 + ((y - from.y) / distance) * bend;
  const midY = (from.y + y) / 2 - ((x - from.x) / distance) * bend;
  const frames = [
    { transform: `translate(${from.x - 4}px, ${from.y - 3}px)` },
    { transform: `translate(${midX - 4}px, ${midY - 3}px)`, offset: 0.5 },
    { transform: `translate(${x - 4}px, ${y - 3}px)` },
  ];
  const animation = cursor.animate(frames, {
    duration: getGlideMs(distance),
    easing: "cubic-bezier(.45,.05,.25,1)",
    fill: "forwards",
  });
  return animation.finished.then(() => {
    placeCursorNode(cursorPoint);
    animation.cancel();
  });
}

function pressCursor() {
  ensureCursor()
    .querySelector("svg")
    .animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(.84)" },
        { transform: "scale(1)" },
      ],
      { duration: 260, easing: "ease-out" },
    );
}

function animateOnce(node, frames, options) {
  node.animate(frames, { fill: "forwards", ...options }).finished.then(() => {
    node.remove();
  });
}

function showcaseClick(x, y) {
  const burst = createLayer("vc-burst", { left: `${x}px`, top: `${y}px` });
  animateOnce(
    burst,
    [
      { transform: "scale(.15)", opacity: 0.95 },
      { transform: "scale(1)", opacity: 0 },
    ],
    { duration: 720, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
  const ring = createLayer("vc-burst-ring", { left: `${x}px`, top: `${y}px` });
  animateOnce(
    ring,
    [
      { transform: "scale(.3)", opacity: 0.9 },
      { transform: "scale(1.3)", opacity: 0 },
    ],
    { duration: 680, delay: 60, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
}

function bugClick(x, y, rect) {
  const ring = createLayer("vc-ring", { left: `${x}px`, top: `${y}px` });
  animateOnce(
    ring,
    [
      { transform: "scale(.4)", opacity: 1 },
      { transform: "scale(1.6)", opacity: 0 },
    ],
    { duration: 650, easing: "ease-out" },
  );
  if (!rect) {
    return;
  }
  const highlight = createLayer("vc-highlight", {
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
  setTimeout(() => {
    highlight.style.opacity = "0";
  }, 1100);
  setTimeout(() => highlight.remove(), 1450);
}

/** Plays the click effect for the current mode at (x, y). */
function clickEffect(x, y, rect) {
  pressCursor();
  if (IS_BUG_MODE) {
    bugClick(x, y, rect);
  } else {
    showcaseClick(x, y);
  }
}

// ---------- closing card ----------

function card(html) {
  remove("card");
  const node = createLayer("vc-card", {}, html);
  tag([node], "card");
}

function restoreAfterLoad() {
  ensureRoot();
  ensureCursor();
  currentCaption = readState().caption ?? null;
  renderCaption(false);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", restoreAfterLoad, {
    once: true,
  });
} else {
  restoreAfterLoad();
}

window.__videoCapture = {
  box,
  caption,
  card,
  clear,
  clickEffect,
  focus,
  moveCursor,
  remove,
  zoom,
};
