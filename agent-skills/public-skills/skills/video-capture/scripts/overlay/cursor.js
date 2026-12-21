// Overlay cursor: its glide between targets and the click effect per mode.

const CURSOR_SVG =
  '<svg viewBox="0 0 24 24" width="32" height="32"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function _getDefaultCursorPoint() {
  return {
    x: Math.round(innerWidth * 0.62),
    y: Math.round(innerHeight * 0.58),
  };
}

function _placeCursorNode(point) {
  cursor.style.transform = `translate(${point.x - 4}px, ${point.y - 3}px)`;
}

function _ensureCursor() {
  if (cursor && _ensureRoot().contains(cursor)) {
    return cursor;
  }
  // Untagged on purpose: clear() must never remove the cursor.
  cursor = _createLayer({ className: "vc-cursor", html: CURSOR_SVG });
  cursorPoint = cursorPoint ?? _readState().cursor ?? _getDefaultCursorPoint();
  _placeCursorNode(cursorPoint);
  return cursor;
}

function _getGlideMs(distance) {
  return Math.round(Math.max(450, Math.min(1100, 280 + distance * 0.55)));
}

/**
 * Glides the cursor to (x, y) along a slight arc, like a hand on a mouse.
 * Resolves when it arrives, so the real click happens under the cursor.
 */
function moveCursor(x, y) {
  _ensureCursor();
  const from = cursorPoint;
  const distance = Math.hypot(x - from.x, y - from.y);
  cursorPoint = { x, y };
  _writeState({ cursor: cursorPoint });
  if (distance < 2) {
    _placeCursorNode(cursorPoint);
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
    duration: _getGlideMs(distance),
    easing: "cubic-bezier(.45,.05,.25,1)",
    fill: "forwards",
  });
  return animation.finished.then(() => {
    _placeCursorNode(cursorPoint);
    animation.cancel();
  });
}

function _pressCursor() {
  _ensureCursor()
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

/** Plays a keyframe animation on `node` once, then removes the node. */
function _animateOnce({ node, frames, timing }) {
  node.animate(frames, { fill: "forwards", ...timing }).finished.then(() => {
    node.remove();
  });
}

function _showcaseClick({ x, y }) {
  const burst = _createLayer({
    className: "vc-burst",
    styles: { left: `${x}px`, top: `${y}px` },
  });
  _animateOnce({
    node: burst,
    frames: [
      { transform: "scale(.15)", opacity: 0.95 },
      { transform: "scale(1)", opacity: 0 },
    ],
    timing: { duration: 720, easing: "cubic-bezier(.2,.7,.3,1)" },
  });
  const ring = _createLayer({
    className: "vc-burst-ring",
    styles: { left: `${x}px`, top: `${y}px` },
  });
  _animateOnce({
    node: ring,
    frames: [
      { transform: "scale(.3)", opacity: 0.9 },
      { transform: "scale(1.3)", opacity: 0 },
    ],
    timing: { duration: 680, delay: 60, easing: "cubic-bezier(.2,.7,.3,1)" },
  });
}

function _bugClick({ x, y, rect }) {
  const ring = _createLayer({
    className: "vc-ring",
    styles: { left: `${x}px`, top: `${y}px` },
  });
  _animateOnce({
    node: ring,
    frames: [
      { transform: "scale(.4)", opacity: 1 },
      { transform: "scale(1.6)", opacity: 0 },
    ],
    timing: { duration: 650, easing: "ease-out" },
  });
  if (!rect) {
    return;
  }
  const highlight = _createLayer({
    className: "vc-highlight",
    styles: {
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    },
  });
  setTimeout(() => {
    highlight.style.opacity = "0";
  }, 1100);
  setTimeout(() => highlight.remove(), 1450);
}

/** Plays the click effect for the current mode at (x, y). */
function clickEffect(x, y, rect) {
  _pressCursor();
  if (IS_BUG_MODE) {
    _bugClick({ x, y, rect });
  } else {
    _showcaseClick({ x, y });
  }
}
