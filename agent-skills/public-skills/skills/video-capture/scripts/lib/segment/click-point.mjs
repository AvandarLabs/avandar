// Where a click on an element will land, so the overlay's cursor and click
// effect are drawn at that point.
import {
  createOutsideViewportError,
  getVisibleRect,
  scrollToTarget,
} from "./target.mjs";
import { isPointInViewport } from "./viewport.mjs";

/** Playwright never clicks a part of an element this small, in pixels. */
const MAX_IGNORED_AREA = 0.99;

/**
 * What a click must not land on when a scene clicks the element around it, for
 * example the link in a consent label. Fields are missing here because a click
 * on a label's field does what a click on the label does.
 */
const NESTED_CONTROLS =
  'a, button, select, summary, [role="button"], [role="link"]';

/** How far from such a control a click stays, since browsers round points. */
const CONTROL_MARGIN = 2;

/** Long enough for Playwright to try every way of scrolling to a target. */
const UNCOVER_TIMEOUT_MS = 1000;

/**
 * Returns the viewport point of Playwright's `options.position`, for a click
 * or glide to a spot inside the element at `rect`. `position` is relative to
 * the element's padding box, so `borderOffset` holds the widths of its left
 * and top borders.
 */
export function getTargetPointFromRect({
  rect,
  position,
  borderOffset = null,
}) {
  return {
    x: rect.x + (borderOffset?.left ?? 0) + position.x,
    y: rect.y + (borderOffset?.top ?? 0) + position.y,
  };
}

function _clipRectToViewport({ rect, viewport }) {
  const x = Math.max(rect.x, 0);
  const y = Math.max(rect.y, 0);
  return {
    x,
    y,
    width: Math.max(0, Math.min(rect.x + rect.width, viewport.width) - x),
    height: Math.max(0, Math.min(rect.y + rect.height, viewport.height) - y),
  };
}

/**
 * Returns the center of the first of an element's drawn `rects` that shows
 * inside `viewport`, or null when none does. Playwright clicks there when a
 * scene passes no `position`. A link that wraps has one rect per line, and
 * the center of its bounding box may be beside the text.
 */
export function getVisibleCenterFromRects({ rects, viewport }) {
  const visibleRect = rects
    .map((rect) => _clipRectToViewport({ rect, viewport }))
    .find((rect) => rect.width * rect.height > MAX_IGNORED_AREA);
  return visibleRect
    ? {
        x: visibleRect.x + visibleRect.width / 2,
        y: visibleRect.y + visibleRect.height / 2,
      }
    : null;
}

/**
 * Returns where the page in `frame` sits on the recorded viewport, and at what
 * scale. An iframe's page only knows its own coordinates, so its root element
 * is measured from both sides.
 */
async function _getPagePlacement(frame) {
  if (!frame?.parentFrame()) {
    return { x: 0, y: 0, scale: 1 };
  }
  const root = frame.locator(":root");
  const outerBox = await root.boundingBox();
  const innerBox = await root.evaluate((element) => {
    const { x, y, width } = element.getBoundingClientRect();
    return { x, y, width };
  });
  const scale = outerBox.width / innerBox.width;
  return {
    x: outerBox.x - innerBox.x * scale,
    y: outerBox.y - innerBox.y * scale,
    scale,
  };
}

/** Lists an element and every iframe around it, each with its placement. */
async function _getPlacedElements(handle) {
  const frame = await handle.ownerFrame();
  const placedElement = { handle, placement: await _getPagePlacement(frame) };
  return frame?.parentFrame()
    ? [placedElement, ...(await _getPlacedElements(await frame.frameElement()))]
    : [placedElement];
}

/** Reads, in its own page's coordinates, what decides where a click lands. */
function _readLayout(handle) {
  const readInPage = (element, { maxIgnoredArea, nestedControls, margin }) => {
    const { defaultView } = element.ownerDocument;
    const getDrawnChildren = (node) => {
      const assigned = node.assignedNodes?.({ flatten: true }) ?? [];
      return assigned.length
        ? assigned
        : [...(node.shadowRoot ?? node).childNodes];
    };
    const hasContent = (node, pseudo) => {
      return defaultView.getComputedStyle(node, pseudo).content !== "none";
    };
    const isDrawn = ({ width, height }) => width * height > maxIgnoredArea;
    // Whether a click in the middle of a rect stays off the controls in `node`.
    const createIsClearOfControls = (node) => {
      const controlRects = [...node.querySelectorAll(nestedControls)].flatMap(
        (control) => [...control.getClientRects()],
      );
      return (rect) => {
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        return !controlRects.some((control) => {
          return (
            x > control.x - margin &&
            x < control.x + control.width + margin &&
            y > control.y - margin &&
            y < control.y + control.height + margin
          );
        });
      };
    };
    let needsPosition = false;
    // An inline element's own rects are its lines of text, whatever the size
    // of an image or block in it. Playwright goes by what it holds instead,
    // starting with `::before`. Only the element's own rects show a script
    // that one, so an element with a `::before` is clicked at a set position.
    const getRects = (node) => {
      if (node.nodeType === 3) {
        const range = node.ownerDocument.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()];
      }
      if (node.nodeType !== 1) {
        return [];
      }
      const { display } = defaultView.getComputedStyle(node);
      const ownRects = [...node.getClientRects()];
      const isInlineBox =
        ["contents", "inline"].includes(display) &&
        !node.matches("audio, canvas, iframe, object, svg, svg *, video");
      if (!isInlineBox) {
        return ownRects;
      }
      const children = getDrawnChildren(node);
      const childRects = children.flatMap(getRects);
      const hasBefore = hasContent(node, "::before");
      if (!childRects.some(isDrawn)) {
        // Such as an icon font's `<i>` with no size of its own.
        needsPosition ||=
          children.length > 0 || hasBefore || hasContent(node, "::after");
        return ownRects;
      }
      if (!hasBefore) {
        return childRects;
      }
      const clearRects = [...ownRects, ...childRects].filter(
        createIsClearOfControls(node),
      );
      if (!clearRects.some(isDrawn)) {
        return childRects;
      }
      needsPosition = true;
      return clearRects;
    };
    const style = defaultView.getComputedStyle(element);
    const rects = getRects(element).map(({ x, y, width, height }) => {
      return { x, y, width, height };
    });
    return {
      rects,
      needsPosition,
      borderOffset: {
        left: Number.parseFloat(style.borderLeftWidth) || 0,
        top: Number.parseFloat(style.borderTopWidth) || 0,
      },
      ignoresPointer: style.pointerEvents === "none",
    };
  };
  return handle.evaluate(readInPage, {
    maxIgnoredArea: MAX_IGNORED_AREA,
    nestedControls: NESTED_CONTROLS,
    margin: CONTROL_MARGIN,
  });
}

/**
 * Returns the element's viewport `rect` and the `point` a click will land on
 * without scrolling further, or a null `point` when it is off screen. The
 * click must use the returned `position`. When the scene passed none, it is
 * only set when Playwright may click the middle of something a script cannot
 * measure, such as `::before` content.
 */
async function _measureClickPoint({ locator, viewport, position }) {
  const rect = await getVisibleRect({ locator, viewport });
  const placedElements = await _getPlacedElements(
    await locator.elementHandle(),
  );
  const [{ handle, placement }] = placedElements;
  const { rects, needsPosition, borderOffset, ignoresPointer } =
    await _readLayout(handle);
  const point = position
    ? getTargetPointFromRect({ rect, position, borderOffset })
    : getVisibleCenterFromRects({
        rects: rects.map(({ x, y, width, height }) => {
          return {
            x: placement.x + x * placement.scale,
            y: placement.y + y * placement.scale,
            width: width * placement.scale,
            height: height * placement.scale,
          };
        }),
        viewport,
      });
  const isVisible = point && isPointInViewport({ point, viewport });
  const generatedPosition =
    needsPosition && isVisible
      ? {
          x: point.x - rect.x - borderOffset.left,
          y: point.y - rect.y - borderOffset.top,
        }
      : null;
  return {
    rect,
    point: isVisible ? point : null,
    position: position ?? generatedPosition,
    placedElements,
    ignoresPointer,
  };
}

/**
 * Says what covers an element at a point on the viewport: "nothing", so the
 * pointer would hit it, "pinned" content such as a sticky header, which
 * scrolling can move it out from under, or "other".
 */
function _getCoverAtPoint({ handle, placement, point }) {
  return handle.evaluate(
    (element, { x, y }) => {
      const { defaultView } = element.ownerDocument;
      const getDeepestHit = (root) => {
        const hit = root.elementFromPoint(x, y);
        const isHost = hit?.shadowRoot && hit !== root.host;
        return isHost ? (getDeepestHit(hit.shadowRoot) ?? hit) : hit;
      };
      const getParent = (node) => {
        return (
          node.assignedSlot ?? node.parentElement ?? node.getRootNode().host
        );
      };
      const isInside = (node, container) => {
        return Boolean(
          node && (node === container || isInside(getParent(node), container)),
        );
      };
      const isPinned = (node) => {
        if (!node || isInside(element, node)) {
          return false;
        }
        const { position } = defaultView.getComputedStyle(node);
        return (
          ["fixed", "sticky"].includes(position) || isPinned(getParent(node))
        );
      };
      const hit = getDeepestHit(element.ownerDocument);
      if (isInside(hit, element)) {
        return "nothing";
      }
      return isPinned(hit) ? "pinned" : "other";
    },
    {
      x: (point.x - placement.x) / placement.scale,
      y: (point.y - placement.y) / placement.scale,
    },
  );
}

/**
 * Says what covers the click point, as `_getCoverAtPoint` does. Checks the
 * iframes around the element too, since the page above can cover those.
 */
async function _getCover({ placedElements, point }) {
  if (!point) {
    return "other";
  }
  const covers = await Promise.all(
    placedElements.map(({ handle, placement }) => {
      return _getCoverAtPoint({ handle, placement, point });
    }),
  );
  return covers.find((cover) => cover !== "nothing") ?? "nothing";
}

/**
 * Has Playwright scroll to the click point the way its click will. This is a
 * hover, because a forced trial click presses the button for real. It still
 * sends the page a mouse move, so call it only when the point is covered or
 * off screen. Throws when a target that must not stay covered does.
 */
async function _scrollWithTrialHover({
  locator,
  position,
  timeout,
  isForced,
  canStayCovered,
}) {
  const options = {
    trial: true,
    ...(position ? { position } : {}),
    ...(timeout === undefined ? {} : { timeout }),
  };
  if (isForced) {
    await locator.hover({ ...options, force: true });
    return;
  }
  if (!canStayCovered) {
    await locator.hover(options);
    return;
  }
  try {
    await locator.hover({ ...options, timeout: UNCOVER_TIMEOUT_MS });
  } catch {
    await locator.hover({ ...options, force: true });
  }
}

/**
 * Scrolls to where Playwright would click a located element, and returns that
 * viewport `point` with the element's `rect`. Use it to put the cursor where a
 * click will land, and pass the returned `position`, if any, to that click.
 *
 * Throws when the viewer could not see the point, or when something else
 * covers it, unless `force` is set as it will be for the click. Pass
 * `canStayCovered` to only point at the element, which may then be disabled.
 */
export async function scrollToClickPoint({
  locator,
  viewport,
  position = null,
  force = false,
  timeout,
  canStayCovered = false,
}) {
  await scrollToTarget({ locator, viewport });
  const target = { locator, viewport, position };
  const measured = await _measureClickPoint(target);
  const { rect, point, placedElements, ignoresPointer } = measured;
  const cover = await _getCover({ placedElements, point });
  const isForced =
    force || (canStayCovered && (ignoresPointer || cover !== "pinned"));
  // Forced, Playwright skips its own hit test. Without a position it then has
  // nothing left to scroll to either.
  if (point && (cover === "nothing" || (isForced && !position))) {
    return { rect, point, position: measured.position };
  }
  await _scrollWithTrialHover({
    locator,
    position: measured.position,
    timeout,
    isForced,
    canStayCovered,
  });
  const scrolled = await _measureClickPoint({
    ...target,
    position: measured.position,
  });
  if (!scrolled.point) {
    throw createOutsideViewportError({ locator, viewport });
  }
  return {
    rect: scrolled.rect,
    point: scrolled.point,
    position: scrolled.position,
  };
}
