import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPointerApi } from "../lib/segment/pointer-api.mjs";

const VIEWPORT = { width: 800, height: 600 };
const TALL_PART = { x: 0, y: 0, width: 600, height: 3000 };

/** Creates a DOM node with no parent. `position` is its computed style. */
function _createFakeNode({ position = "static", childNodes = [], ...rest }) {
  return {
    nodeType: 1,
    childNodes,
    position,
    matches: () => false,
    getRootNode: () => ({}),
    ...rest,
  };
}

function _getBoundingBoxFromRects(rects) {
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x,
    height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y,
  };
}

/**
 * Creates an element handle over fake DOM nodes. `getParts` returns its client
 * rects right now, `getHit` what is on top at a viewport point,
 * `childNodes` what an inline element holds, `generated` which pseudo-elements
 * have content, and `controls` the links and buttons inside it.
 */
function _createFakeHandle({
  getParts,
  getHit,
  pointerEvents = "auto",
  childNodes = [],
  generated = [],
  controls = [],
}) {
  const getBox = () => _getBoundingBoxFromRects(getParts());
  const element = _createFakeNode({
    childNodes,
    getBoundingClientRect: getBox,
    getClientRects: getParts,
    querySelectorAll: () => controls,
    ownerDocument: {
      elementFromPoint: (x, y) => getHit({ x, y, element }),
      defaultView: {
        getComputedStyle: (node, pseudo) => {
          const hasContent = node === element && generated.includes(pseudo);
          return {
            content: hasContent ? '""' : "none",
            display: node.childNodes.length ? "inline" : "block",
            position: node.position,
            borderLeftWidth: "0px",
            borderTopWidth: "0px",
            pointerEvents,
          };
        },
      },
    },
  });
  return {
    boundingBox: async () => getBox(),
    evaluate: async (run, arg) => run(element, arg),
    ownerFrame: async () => ({ parentFrame: () => null }),
  };
}

/**
 * Creates a locator for a fake target, whose client rects are `parts` before
 * any scroll, and lists the `hovers` and `clicks` it gets. A trial hover
 * scrolls it up by `hoverScroll`. Something at `coverPosition` covers the
 * target in the viewport's top `headerHeight` pixels.
 */
function _createFakeLocator({
  hoverScroll = 0,
  parts = [TALL_PART],
  headerHeight = 0,
  coverPosition = "sticky",
  pointerEvents,
  childNodes,
  generated,
  controls,
}) {
  const hovers = [];
  const clicks = [];
  const cover = _createFakeNode({ position: coverPosition });
  let scrollTop = 0;
  const getParts = () => {
    return parts.map((part) => ({ ...part, y: part.y - scrollTop }));
  };
  const getHit = ({ x, y, element }) => {
    const isOnTarget = getParts().some((part) => {
      return (
        x >= part.x &&
        y >= part.y &&
        x < part.x + part.width &&
        y < part.y + part.height
      );
    });
    const isInViewport = y >= 0 && y < VIEWPORT.height;
    return isOnTarget &&
      isInViewport &&
      y >= headerHeight &&
      pointerEvents !== "none"
      ? element
      : cover;
  };
  const handle = _createFakeHandle({
    getParts,
    getHit,
    pointerEvents,
    childNodes,
    generated,
    controls,
  });
  const locator = {
    ...handle,
    elementHandle: async () => handle,
    scrollIntoViewIfNeeded: async () => {},
    hover: async (options) => {
      hovers.push(options);
      scrollTop = hoverScroll;
      const isCovered = headerHeight > 0 && getParts()[0].y < headerHeight;
      if (!options.force && (isCovered || pointerEvents === "none")) {
        throw new Error("Timeout: something intercepts pointer events");
      }
    },
    click: async (options) => {
      clicks.push(options);
    },
  };
  return { locator, hovers, clicks };
}

/** Creates the pointer helpers over a `_createFakeLocator` with `options`. */
function _createFakePointer(options) {
  const { locator, hovers, clicks } = _createFakeLocator(options);
  const overlayCalls = [];
  const pointer = createPointerApi({
    name: "one",
    viewport: VIEWPORT,
    page: { waitForTimeout: async () => {} },
    now: () => 0,
    callOverlay: async (...args) => {
      overlayCalls.push(args);
    },
    state: { unexpectedPages: [], clicks: [] },
    overlayState: { update: async () => {} },
  });
  const getPoint = (wantedMethod) => {
    const [, x, y] = overlayCalls.find(([method]) => method === wantedMethod);
    return { x, y };
  };
  return { pointer, locator, hovers, clicks, overlayCalls, getPoint };
}

describe("createPointerApi", () => {
  it("draws the click effect where a position lands after it scrolls into view", async () => {
    const fake = _createFakePointer({ hoverScroll: 2200 });
    const position = { x: 100, y: 2500 };
    await fake.pointer.click(fake.locator, { position });
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 100, y: 300 });
    assert.deepEqual(fake.hovers, [{ trial: true, position }]);
  });

  it("clicks the visible part of a tall element without hovering first", async () => {
    const fake = _createFakePointer({});
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 300, y: 300 });
    assert.deepEqual(fake.hovers, []);
  });

  it("points at the first line of a link that wraps", async () => {
    const fake = _createFakePointer({
      parts: [
        { x: 200, y: 10, width: 60, height: 20 },
        { x: 0, y: 40, width: 100, height: 20 },
      ],
    });
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 230, y: 20 });
  });

  it("points at the image in a link, not at the text line under it", async () => {
    const image = _createFakeNode({
      getClientRects: () => [{ x: 10, y: 100, width: 80, height: 60 }],
    });
    const fake = _createFakePointer({
      parts: [{ x: 10, y: 146, width: 80, height: 18 }],
      childNodes: [image],
    });
    await fake.pointer.moveTo(fake.locator);
    assert.deepEqual(fake.getPoint("moveCursor"), { x: 50, y: 130 });
  });

  it("clicks where it points on a link whose icon comes from CSS", async () => {
    const comment = _createFakeNode({ nodeType: 8 });
    const text = _createFakeNode({
      getClientRects: () => [{ x: 60, y: 100, width: 80, height: 20 }],
    });
    const clickLink = async (childNodes) => {
      const fake = _createFakePointer({
        parts: [{ x: 10, y: 100, width: 130, height: 20 }],
        childNodes,
        generated: ["::before"],
      });
      await fake.pointer.click(fake.locator, { button: "right" });
      assert.deepEqual(fake.getPoint("clickEffect"), { x: 75, y: 110 });
      assert.deepEqual(fake.clicks, [
        { button: "right", position: { x: 65, y: 10 } },
      ]);
    };
    await clickLink([comment]);
    await clickLink([text]);
  });

  it("clicks the link itself when nothing in it can be measured", async () => {
    const icon = _createFakeNode({ getClientRects: () => [] });
    const flatIcon = _createFakeNode({
      getClientRects: () => [{ x: 10, y: 115, width: 24, height: 0 }],
    });
    const clickIconLink = async (childNodes) => {
      const fake = _createFakePointer({
        parts: [{ x: 10, y: 100, width: 24, height: 20 }],
        childNodes,
      });
      await fake.pointer.click(fake.locator);
      assert.deepEqual(fake.getPoint("clickEffect"), { x: 22, y: 110 });
      assert.deepEqual(fake.clicks, [{ position: { x: 12, y: 10 } }]);
    };
    await clickIconLink([icon]);
    await clickIconLink([flatIcon]);
  });

  describe("on a label with a link in the middle", () => {
    const text = _createFakeNode({
      getClientRects: () => [{ x: 30, y: 100, width: 40, height: 20 }],
    });
    const link = _createFakeNode({
      getClientRects: () => [{ x: 70, y: 100, width: 140, height: 20 }],
    });
    const clickLabel = async (options) => {
      const fake = _createFakePointer({
        parts: [{ x: 10, y: 100, width: 200, height: 20 }],
        controls: [link],
        ...options,
      });
      await fake.pointer.click(fake.locator);
      return { point: fake.getPoint("clickEffect"), clicks: fake.clicks };
    };

    it("clicks the text beside the link when CSS draws the checkbox", async () => {
      assert.deepEqual(
        await clickLabel({ childNodes: [text, link], generated: ["::before"] }),
        { point: { x: 50, y: 110 }, clicks: [{ position: { x: 40, y: 10 } }] },
      );
    });

    it("stays off the link's edge, where rounding could hit it", async () => {
      const { point } = await clickLabel({
        childNodes: [text, link],
        generated: ["::before"],
        parts: [{ x: 10, y: 100, width: 119, height: 20 }],
      });
      assert.deepEqual(point, { x: 50, y: 110 });
    });

    it("leaves the click to Playwright when CSS only adds a star at the end", async () => {
      assert.deepEqual(
        await clickLabel({ childNodes: [text, link], generated: ["::after"] }),
        { point: { x: 50, y: 110 }, clicks: [{}] },
      );
    });

    it("leaves the click to Playwright when there is only the link to point at", async () => {
      const { clicks } = await clickLabel({
        childNodes: [link],
        generated: ["::before"],
      });
      assert.deepEqual(clicks, [{}]);
    });
  });

  it("uncovers the point it will click on a link whose icon comes from CSS", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      childNodes: [_createFakeNode({ nodeType: 8 })],
      generated: ["::before"],
      headerHeight: 80,
      hoverScroll: -300,
    });
    const position = { x: 100, y: 20 };
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 100, y: 340 });
    assert.deepEqual(fake.hovers, [{ trial: true, position }]);
    assert.deepEqual(fake.clicks, [{ position }]);
  });

  it("scrolls a target out from under a sticky header before it clicks", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      headerHeight: 80,
      hoverScroll: -300,
    });
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 100, y: 340 });
    assert.deepEqual(fake.hovers, [{ trial: true }]);
  });

  it("draws nothing when a click target stays covered", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      headerHeight: 80,
    });
    await assert.rejects(
      () => fake.pointer.click(fake.locator, { timeout: 500 }),
      /intercepts pointer events/,
    );
    assert.deepEqual(fake.overlayCalls, []);
    assert.deepEqual(fake.clicks, []);
    assert.deepEqual(fake.hovers, [{ trial: true, timeout: 500 }]);
  });

  it("clicks once, without a trial, when a scene forces a covered click", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      headerHeight: 80,
    });
    await fake.pointer.click(fake.locator, { force: true });
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 100, y: 40 });
    assert.deepEqual(fake.hovers, []);
    assert.deepEqual(fake.clicks, [{ force: true }]);
  });

  it("scrolls a forced click's position into view the way the click will", async () => {
    const fake = _createFakePointer({ hoverScroll: 2200 });
    const position = { x: 100, y: 2500 };
    await fake.pointer.click(fake.locator, { force: true, position });
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 100, y: 300 });
    assert.deepEqual(fake.hovers, [{ trial: true, force: true, position }]);
    assert.deepEqual(fake.clicks, [{ force: true, position }]);
  });

  it("points at a disabled target that ignores the pointer", async () => {
    const fake = _createFakePointer({ pointerEvents: "none" });
    await fake.pointer.moveTo(fake.locator);
    assert.deepEqual(fake.getPoint("moveCursor"), { x: 300, y: 300 });
    assert.deepEqual(fake.hovers, []);
  });

  it("points at a checkbox under its styled cover without scrolling around", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      headerHeight: 80,
      coverPosition: "absolute",
    });
    await fake.pointer.moveTo(fake.locator);
    assert.deepEqual(fake.getPoint("moveCursor"), { x: 100, y: 40 });
    assert.deepEqual(fake.hovers, []);
  });

  it("still points at a target that a pinned header covers for good", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 0, y: 20, width: 200, height: 40 }],
      headerHeight: 80,
    });
    await fake.pointer.moveTo(fake.locator);
    assert.deepEqual(fake.getPoint("moveCursor"), { x: 100, y: 40 });
    assert.deepEqual(fake.hovers, [
      { trial: true, timeout: 1000 },
      { trial: true, force: true },
    ]);
  });

  it("throws before drawing when the point stays outside the viewport", async () => {
    const fake = _createFakePointer({});
    await assert.rejects(
      () => fake.pointer.moveTo(fake.locator, { position: { x: 1, y: 2500 } }),
      /outside the visible viewport/,
    );
    assert.deepEqual(fake.overlayCalls, []);
  });

  // Puts the fake target in an iframe at (100, 50), drawn at double size.
  const moveIntoIframe = async ({ fake, isCovered }) => {
    const handle = await fake.locator.elementHandle();
    const frameElement = _createFakeHandle({
      getParts: () => [{ x: 100, y: 50, width: 700, height: 550 }],
      getHit: ({ element }) => {
        return isCovered ? _createFakeNode({ position: "fixed" }) : element;
      },
    });
    const root = {
      boundingBox: async () => ({ x: 100, y: 50, width: 700, height: 550 }),
      evaluate: async () => ({ x: 0, y: 0, width: 350 }),
    };
    fake.locator.elementHandle = async () => {
      return {
        ...handle,
        ownerFrame: async () => ({
          parentFrame: () => ({ parentFrame: () => null }),
          frameElement: async () => frameElement,
          locator: () => root,
        }),
      };
    };
  };

  it("points inside an iframe in the recorded viewport's coordinates", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 10, y: 20, width: 40, height: 30 }],
    });
    await moveIntoIframe({ fake, isCovered: false });
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getPoint("clickEffect"), { x: 160, y: 120 });
    assert.deepEqual(fake.hovers, []);
  });

  it("tries to uncover a target when something covers the iframe it is in", async () => {
    const fake = _createFakePointer({
      parts: [{ x: 10, y: 20, width: 40, height: 30 }],
    });
    await moveIntoIframe({ fake, isCovered: true });
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.hovers, [{ trial: true }]);
  });
});
