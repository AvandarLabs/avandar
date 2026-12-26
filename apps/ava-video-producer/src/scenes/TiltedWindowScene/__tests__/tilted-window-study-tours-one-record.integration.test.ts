import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  drawFrame,
  drawFrames,
  drawMarkup,
  findText,
  getFrameRange,
  getOpacity,
  getStyle,
  getTextOpacity,
  getTextWidth,
  getTheme,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBlur,
  getBoundsFromQuad,
  getContentSize,
  getPaintedPicturePoint,
  getPaintedPoint,
  getPicturePoint,
  getPictureRect,
  getQuad,
  getSharedArea,
  getTitlebarHeight,
  isInsideContent,
  type Point,
  type Quad,
} from "./windowPlaces.fixtures";

const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");

const plan = readPlan({ path: "vocabulary/tilted-window" });
/** Parts of the captured pictures, as fractions of each picture. */
const SAVE_BUTTON = { left: 0.893, right: 0.977, bottom: 0.9767 };
const FIRST_FIELD = {
  start: { x: 0.356, y: 0.392 },
  end: { x: 0.42, y: 0.411 },
};
const FIRST_ROW = {
  start: { x: 0.167, y: 0.0705 },
  end: { x: 0.253, y: 0.0865 },
};
const SECOND_ROW_TOP = 0.127;
const LIST_HEADER_BOTTOM = 0.0365;
const RECORD = {
  titleStart: { x: 0.337, y: 0.07 },
  titleEnd: { x: 0.495, y: 0.105 },
  fieldName: { x: 0.355, y: 0.22 },
  fieldValue: { x: 0.452, y: 0.275 },
};
/** The font size of the field names in the captured record, in its pixels. */
const FIELD_NAME_SIZE = 12;
const PICTURE_HEIGHT = 900;
/** What both captured maps have to show, from the first to the last letter. */
const MAP_PARTS = {
  title: { start: { x: 0.176, y: 0.075 }, end: { x: 0.327, y: 0.097 } },
  savedState: { start: { x: 0.335, y: 0.075 }, end: { x: 0.414, y: 0.097 } },
  credit: { start: { x: 0.557, y: 0.9667 }, end: { x: 0.9855, y: 0.98 } },
};

/** The outline around a part of a window's picture. */
function _findOutline(root: Element): Element | undefined {
  return Array.from(root.querySelectorAll("*")).find((element) => {
    return /solid/.test(getStyle(element).border ?? "");
  });
}

/** The outline as painted, its line included. */
function _getOutlineQuad({
  window,
  outline,
}: Readonly<{ window: Element; outline: Element }>): Quad {
  const { left, top, width, height } = getStyle(outline);
  const picture = getPictureRect({ window });
  const [x, y, across, down] = [left, top, width, height].map(
    Number.parseFloat,
  );
  const at = (point: Readonly<Point>): Point => {
    return getPaintedPoint({
      window,
      point: {
        x: picture.x + point.x,
        y: picture.y + point.y + getTitlebarHeight(window),
      },
    });
  };
  return [
    at({ x, y }),
    at({ x: x + across, y }),
    at({ x: x + across, y: y + down }),
    at({ x, y: y + down }),
  ];
}

test("the import ends its scroll with the whole Save Dataset button in view", () => {
  [90, 104].forEach((frame) => {
    const [window] = getWindows(drawFrame({ plan, frame }));
    const area = getContentSize(window);
    [SAVE_BUTTON.left, SAVE_BUTTON.right].forEach((x) => {
      const button = getPaintedPicturePoint({
        window,
        at: { x, y: SAVE_BUTTON.bottom },
      });
      const edge = getPaintedPoint({
        window,
        point: {
          x: getPicturePoint({ window, at: { x, y: 0 } }).x,
          y: area.height + getTitlebarHeight(window),
        },
      });
      assert.ok(edge.y - button.y >= 16, `f${frame}: ${edge.y - button.y}`);
    });
    const picture = getPictureRect({ window });
    assert.ok(
      picture.y + picture.height >= area.height,
      "no empty strip below the picture",
    );
    [FIRST_FIELD.start, FIRST_FIELD.end].forEach((at) => {
      assert.ok(isInsideContent({ window, at, clearance: 8 }));
    });
  });
});

test("the import title is gone before the map comes, and the map title stands on f118", () => {
  const drawn = drawFrames({
    plan,
    frames: [99, 103.75, ...getFrameRange({ from: 104, to: 112 }), 118, 159],
  });
  const read = ({
    frame,
    text,
  }: Readonly<{ frame: number; text: string }>): number => {
    return getTextOpacity({ root: drawn.get(frame)!, text });
  };
  ["Import a", "spreadsheet", "Import"].forEach((text) => {
    assert.equal(read({ frame: 99, text }), 1);
    assert.ok(read({ frame: 103.75, text }) < 0.1);
    getFrameRange({ from: 104, to: 112 }).forEach((frame) => {
      assert.equal(
        findText({ root: drawn.get(frame)!, text }),
        undefined,
        `${text} at f${frame}`,
      );
    });
  });
  ["See where", "it lands", "Maps"].forEach((text) => {
    assert.equal(read({ frame: 105, text }), 0);
    [118, 159].forEach((frame) => {
      assert.equal(read({ frame, text }), 1, `${text} at f${frame}`);
      const line = findText({ root: drawn.get(frame)!, text })!;
      assert.match(getStyle(line).transform, /translate\(0\.00px, 0\.00px\)/);
    });
  });
});

test("the second map replaces the first at once, and the push keeps its frames", () => {
  const drawn = drawFrames({ plan, frames: [159, 160, 172, 181, 190, 229] });
  const read = (frame: number) => {
    const [window] = getWindows(drawn.get(frame)!);
    return {
      src: window.querySelector("img")!.getAttribute("src")!,
      lens: getStyle(window.parentElement!).transform ?? "none",
    };
  };
  assert.match(read(159).src, /map-map-cases\.png$/);
  assert.match(read(160).src, /map-map-facilities\.png$/);
  assert.equal(getWindows(drawn.get(160)!).length, 1);
  assert.equal(read(172).lens, "none");
  assert.notEqual(read(181).lens, "none");
  assert.equal(read(190).lens, "scale(1.2000)");
  assert.equal(read(229).lens, "scale(1.2000)");
});

test("both maps show their own title, saved state and credit, pushed in or not", () => {
  const frames = [118, 159, 160, 172, 181, 190, 229];
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const source = makeSource({ themeId });
    drawFrames({ plan, frames, source }).forEach((root, frame) => {
      const [window] = getWindows(root);
      Object.entries(MAP_PARTS).forEach(([part, { start, end }]) => {
        [start, end].forEach((at) => {
          const label = `${themeId}: ${part} at f${frame}`;
          assert.ok(isInsideContent({ window, at, clearance: 8 }), label);
          const { x, y } = getPaintedPicturePoint({ window, at });
          assert.ok(x > 0 && x < 1920 && y > 0 && y < 1080, label);
        });
      });
    });
  });
});

test("the title keeps clear of the window while the camera pushes in", () => {
  // These themes only estimate widths; Figtree Studio measures the same face.
  const { windowHeadline: role } = getTheme(
    makeSource({ themeId: "figtree-studio" }),
  ).semantic.text.stage;
  const push = getFrameRange({ from: 172, to: 191, step: 0.5 });
  ["classic", "avandar"].forEach((themeId) => {
    const source = makeSource({ themeId });
    drawFrames({ plan, frames: [118, ...push, 229], source }).forEach(
      (root, frame) => {
        const { left } = getBoundsFromQuad(getQuad(getWindows(root)[0]));
        const line = findText({ root, text: "See where" })!;
        const fontSize = Number.parseFloat(getStyle(line)["font-size"]);
        const right = 119 + getTextWidth({ text: "See where", fontSize, role });
        assert.ok(right < left, `${themeId} f${frame}: ${right} and ${left}`);
      },
    );
  });
});

test("the list and its title are complete on the first frame of the light field", () => {
  const frames = getFrameRange({ from: 230, to: 239 });
  const drawn = drawFrames({ plan, frames });
  const withoutFootnote = frames.map((frame) => {
    const root = drawn.get(frame)!;
    findText({ root, text: "Fictional demonstration data" })!.remove();
    return root.innerHTML;
  });
  assert.equal(new Set(withoutFootnote).size, 1, "nothing moves after the cut");
  const root = drawn.get(230)!;
  ["Open the", "record", "Cases"].forEach((text) => {
    assert.equal(getTextOpacity({ root, text }), 1, text);
  });
  const [window] = getWindows(root);
  assert.equal(getOpacity(window), 1);
  assert.equal(getBlur(window), 0);
  [FIRST_ROW.start, FIRST_ROW.end].forEach((at) => {
    assert.ok(isInsideContent({ window, at, clearance: 8 }));
  });
});

test("the outline waits for f262, frames only Response case 001 and stays", () => {
  const drawn = drawFrames({
    plan,
    frames: [230, 261, 261.75, 262, 263, 266, 279, 300, 389],
  });
  [230, 261, 261.75].forEach((frame) => {
    assert.equal(_findOutline(drawn.get(frame)!), undefined, `f${frame}`);
  });
  const read = (frame: number): number => {
    return getOpacity(_findOutline(drawn.get(frame)!)!);
  };
  assert.ok(read(262) > 0.4 && read(262) < 1, `it fades in: ${read(262)}`);
  [266, 279, 300, 389].forEach((frame) => {
    assert.equal(read(frame), 1, `f${frame}`);
    const root = drawn.get(frame)!;
    const [window] = getWindows(root);
    const outline = _findOutline(root)!;
    const { left, top, width, height } = getStyle(outline);
    const [x, y, across, down] = [left, top, width, height].map(
      Number.parseFloat,
    );
    const picture = getPictureRect({ window });
    const line = Number.parseFloat(getStyle(outline).border);
    const at = (point: Readonly<Point>): Point => {
      return { x: point.x * picture.width, y: point.y * picture.height };
    };
    const [start, end] = [at(FIRST_ROW.start), at(FIRST_ROW.end)];
    assert.ok(x + line < start.x && x + across - line > end.x);
    assert.ok(y + line < start.y && y + down - line > end.y);
    assert.ok(y > LIST_HEADER_BOTTOM * picture.height, "clear of the header");
    assert.ok(y + down < SECOND_ROW_TOP * picture.height, "clear of row 002");
  });
});

test("the outline shows on the white list in every built-in theme", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const root = drawFrame({
      plan,
      frame: 279,
      source: makeSource({ themeId }),
    });
    const color = /solid (.+)$/.exec(getStyle(_findOutline(root)!).border)![1];
    const ratio = TextContrast.getContrastRatioFromColors({
      foreground: color,
      background: "#ffffff",
    });
    assert.ok(ratio >= 3, `${themeId}: ${ratio}`);
  });
});

test("nothing of the inset is drawn before f280, and it rests from f298", () => {
  const drawn = drawFrames({
    plan,
    frames: [270, 279, 279.75, 280, 281, 298, 299, 340, 389],
  });
  [270, 279, 279.75].forEach((frame) => {
    assert.equal(getWindows(drawn.get(frame)!).length, 1, `f${frame}`);
    assert.doesNotMatch(drawn.get(frame)!.innerHTML, /record-detail/);
  });
  [280, 281].forEach((frame) => {
    assert.equal(getWindows(drawn.get(frame)!).length, 2, `f${frame}`);
  });
  const rest = getWindows(drawn.get(298)!)[1];
  assert.equal(getBlur(rest), 0);
  assert.match(getStyle(rest).transform, /translateX\(0\.00px\)/);
  [299, 340, 389].forEach((frame) => {
    assert.equal(
      getWindows(drawn.get(frame)!)[1].outerHTML,
      rest.outerHTML,
      `f${frame}`,
    );
  });
});

test("the resting inset shows the record's title and fields large enough to read", () => {
  const [, inset] = getWindows(drawFrame({ plan, frame: 298 }));
  Object.entries(RECORD).forEach(([part, at]) => {
    const { x, y } = getPicturePoint({ window: inset, at });
    const area = getContentSize(inset);
    assert.ok(
      x > 4 && y > 4 && x < area.width - 4 && y < area.height - 4,
      part,
    );
  });
  // Letters are as high as the picture is painted at the first field, on the
  // side of the window that is turned away.
  const [from, to] = [0, 0.05].map((step) => {
    return getPaintedPicturePoint({
      window: inset,
      at: { x: RECORD.fieldName.x, y: RECORD.fieldName.y + step },
    });
  });
  const size = (FIELD_NAME_SIZE * (to.y - from.y)) / (0.05 * PICTURE_HEIGHT);
  assert.ok(size >= 14, `field names at ${size}`);
  const { left, top, right, bottom } = getBoundsFromQuad(getQuad(inset));
  assert.ok(left > 0 && top > 0 && right <= 1920 * 0.95 && bottom <= 1040);
});

test("the inset never covers the first row or its outline on its way in", () => {
  drawFrames({
    plan,
    frames: getFrameRange({ from: 280, to: 298, step: 0.25 }),
  }).forEach((root, frame) => {
    const [window, inset] = getWindows(root);
    const outline = _findOutline(root)!;
    assert.equal(
      getSharedArea({
        first: _getOutlineQuad({ window, outline }),
        second: getQuad(inset),
      }),
      0,
      `f${frame}`,
    );
  });
});

test("the last hold is still, and a frame does not depend on the frames before it", () => {
  const [first, ...others] = drawMarkup({ plan, frames: [298, 299, 340, 389] });
  others.forEach((markup) => {
    assert.equal(markup, first);
  });
  const cues = [42, 90, 103, 106, 113, 160, 181, 230, 262, 263, 281, 298];
  const forward = drawMarkup({ plan, frames: cues });
  assert.deepEqual(
    drawMarkup({ plan, frames: cues.slice().reverse() }).reverse(),
    forward,
  );
  const shuffled = [5, 0, 9, 2, 7, 1, 10, 4, 11, 3, 8, 6];
  const mixed = drawMarkup({
    plan,
    frames: shuffled.map((index) => {
      return cues[index];
    }),
  });
  shuffled.forEach((index, position) => {
    assert.equal(mixed[position], forward[index]);
  });
  assert.equal(drawMarkup({ plan, frames: [263] })[0], forward[9]);
});
