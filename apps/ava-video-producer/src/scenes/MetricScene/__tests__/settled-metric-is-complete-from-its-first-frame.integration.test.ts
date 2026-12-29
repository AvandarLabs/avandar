import assert from "node:assert/strict";
import test from "node:test";
import { propNotEq } from "@avandar/utils";
import {
  drawFilm,
  getCompleteTexts,
  getPaintedTexts,
  getPicture,
  getTextColor,
} from "../../../storyboard/StoryFilm/__tests__/filmPicture.fixtures";
import {
  BUILT_IN_THEME_IDS,
  findText,
  getAncestors,
  getFrameRange,
  getOpacity,
  getPaintedRole,
  getStyle,
  getTextWidth,
  getTheme,
  makeSource,
  readPlan,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { COLOR_ROWS } from "../../TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type {
  ResolvedTypeStyle,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type { MetricSceneProps } from "../../scenes.types";

const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");

type MetricProps = Omit<MetricSceneProps, "frame" | "width" | "height">;

const LABEL = "Districts reporting this week";
const NOTE = "Fictional demonstration data";
const LONG_UNIT = "districts of all reports";
const CUE = 10;
const COUNT_FRAMES = 30;

/** A film of one metric that counts from f10 to f40. */
function _readMetric(props: Readonly<Partial<MetricProps>>): Storyboard {
  return readPlan({
    path: "vocabulary/field-colour-cut",
    change: (raw) => {
      return {
        ...raw,
        shots: [
          {
            id: "metric",
            scene: "metric",
            durationInFrames: 90,
            transitionInFrames: 0,
            props: {
              label: LABEL,
              value: 42,
              detail: NOTE,
              countAtFrame: CUE,
              countDurationInFrames: COUNT_FRAMES,
              ...props,
            },
          },
        ],
      };
    },
  });
}

function _toNumber(length: string | undefined): number {
  return Number.parseFloat(length ?? "0");
}

/** The element that paints the number, and its slot when it has one. */
function _getFigure(root: Element): Element {
  return getPaintedTexts(root.querySelector(".metricFigurediv1")!)[0].element;
}

/** A theme that moves the count on another curve. */
function _makeCurveSource(easing: readonly number[]): VideoThemeSource {
  return makeSource({
    semantic: {
      motion: {
        reveal: { easing },
        entrance: { easing },
      },
    },
  });
}

/** A theme that sets the three text roles of a metric another way. */
function _makeTextSource({
  themeId,
  patch,
}: Readonly<{
  themeId: string;
  patch: Readonly<Record<string, unknown>>;
}>): VideoThemeSource {
  return makeSource({
    themeId,
    semantic: {
      text: { stage: { figure: patch, caption: patch, sceneBody: patch } },
    },
  });
}

test("a settled metric is complete on its first frame, its number at the start value", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = drawFilm({
      plan: _readMetric({
        settled: true,
        from: 12.5,
        value: 48.5,
        precision: 1,
        unit: "%",
      }),
      frames: [0, CUE, CUE + COUNT_FRAMES, 89],
      source: makeSource({ themeId }),
    });
    [0, CUE].forEach((frame) => {
      assert.deepEqual(
        getCompleteTexts(drawn.get(frame)!),
        [LABEL, "12.5", "%", NOTE],
        `${themeId}: f${frame}`,
      );
    });
    [CUE + COUNT_FRAMES, 89].forEach((frame) => {
      assert.deepEqual(
        getCompleteTexts(drawn.get(frame)!),
        [LABEL, "48.5", "%", NOTE],
        `${themeId}: f${frame}`,
      );
    });
  });
});

test("a metric without the option still enters layer by layer", () => {
  const drawn = drawFilm({
    plan: _readMetric({}),
    frames: [6, 9, 12, 19, 21, 40, 41, 49],
  });
  const read = (frame: number) => {
    const root = drawn.get(frame)!;
    return [
      root.querySelector("section")!,
      root.querySelector(".metricFigurediv1")!,
      root.querySelector(".metricDetaildiv1")!,
    ].map(getOpacity);
  };
  assert.deepEqual(read(6), [0, 0, 0]);
  const [card, number, note] = read(9);
  assert.ok(card > 0 && card < 1);
  assert.deepEqual([number, note], [0, 0]);
  assert.equal(read(12)[1], 0);
  assert.equal(read(19)[0], 1);
  assert.deepEqual(read(21).slice(1), [1, 0]);
  assert.equal(read(40)[2], 0);
  assert.ok(read(41)[2] > 0);
  assert.equal(read(49)[2], 1);
  const written = drawFilm({
    plan: _readMetric({ settled: false }),
    frames: [9],
  });
  assert.ok(getPicture(written.get(9)!) === getPicture(drawn.get(9)!));
});

test("a settled count answers its cue, never turns back and never passes its end", () => {
  const frames = [
    // Quarter frames where the count sets out, half frames to its end.
    ...getFrameRange({ from: 9.5, to: 14, step: 0.25 }),
    ...getFrameRange({ from: 14.5, to: 40.5, step: 0.5 }),
  ];
  [
    { curve: [0.16, 1, 0.3, 1], from: 12.5, value: 48.5 },
    { curve: [0.25, 2, 0.75, -1], from: 12.5, value: 48.5 },
    { curve: [0.34, 1.56, 0.64, 1], from: 48.5, value: 12.5 },
    { curve: [0.25, -1, 0.75, 2], from: 48.5, value: 12.5 },
  ].forEach(({ curve, from, value }) => {
    const drawn = drawFilm({
      plan: _readMetric({ settled: true, from, value, precision: 1 }),
      frames,
      source: _makeCurveSource(curve),
    });
    const progress = frames.map((frame) => {
      const figure = Number(_getFigure(drawn.get(frame)!).textContent);
      // Adding 0 turns the -0 of a count downward into 0.
      return (figure - from) / (value - from) + 0;
    });
    const message = `${curve.join()} from ${from}: ${progress.join()}`;
    frames.forEach((frame, index) => {
      if (frame <= CUE) {
        assert.equal(progress[index], 0, message);
      }
      if (frame >= CUE + COUNT_FRAMES) {
        assert.equal(progress[index], 1, message);
      }
    });
    assert.ok(progress[frames.indexOf(CUE + 2)] > 0, message);
    progress.slice(1).forEach((share, index) => {
      assert.ok(share >= progress[index] && share <= 1, message);
    });
  });
});

test("a settled metric that starts at its value shows it all along", () => {
  const drawn = drawFilm({
    plan: _readMetric({ settled: true, from: 42, value: 42 }),
    frames: [0, 10, 25, 40, 89],
  });
  drawn.forEach((root) => {
    assert.deepEqual(getCompleteTexts(root), [LABEL, "42", NOTE]);
  });
});

test("the room for a settled number holds every value of its count", () => {
  [
    { from: 0, value: 42, precision: 0, widest: "42" },
    { from: 9.5, value: 10.5, precision: 1, widest: "10.5" },
    { from: 100, value: -5, precision: 0, widest: "100" },
    { from: 980, value: 1200, precision: 0, widest: "1,200" },
  ].forEach(({ widest, ...props }) => {
    const plan = _readMetric({ settled: true, unit: "%", ...props });
    ["classic", "figtree-studio"].forEach((themeId) => {
      const drawn = drawFilm({
        plan,
        frames: getFrameRange({ from: 10, to: 40, step: 3 }),
        source: makeSource({ themeId }),
      });
      drawn.forEach((root, frame) => {
        const figure = _getFigure(root);
        const slot = figure.closest("[data-widest]")!;
        const room = slot.getAttribute("data-widest")!;
        const label = `${themeId} f${frame}: ${figure.textContent} in ${room}`;
        assert.equal(room.length, widest.length, label);
        assert.ok(figure.textContent!.length <= room.length, label);
      });
    });
  });
});

/** How wide a text is, in the size and role it is painted in. */
function _getPaintedWidth({
  element,
  role,
}: Readonly<{ element: Element; role: ResolvedTypeStyle }>): number {
  const owner = getAncestors(element).find((ancestor) => {
    return getStyle(ancestor)["font-size"];
  })!;
  return getTextWidth({
    text: element.textContent!,
    fontSize: _toNumber(getStyle(owner)["font-size"]),
    role: getPaintedRole({ element: owner, role }),
  });
}

/** How high the rows of the name or the note are together. */
function _getRowsHeight(block: Element): number {
  const style = getStyle(block);
  const lineHeight = _toNumber(style["line-height"]);
  const rowHeight = style["line-height"].endsWith("px")
    ? lineHeight
    : lineHeight * _toNumber(style["font-size"]);
  return block.children.length * rowHeight;
}

/** Number and unit fit side by side, and all rows fit below each other. */
function _assertInsideCard({
  root,
  source,
  label,
}: Readonly<{ root: Element; source: VideoThemeSource; label: string }>): void {
  const { stage } = getTheme(source).semantic.text;
  const card = getStyle(root.querySelector("section")!);
  const [paddingY, paddingX] = card.padding.split(" ").map(_toNumber);
  const row = getStyle(root.querySelector(".metricFigurediv1")!);
  const figure = _getFigure(root);
  const unit = findText({ root, text: LONG_UNIT })!;
  const width =
    _getPaintedWidth({ element: figure, role: stage.figure }) +
    _toNumber(row.gap) +
    _getPaintedWidth({ element: unit, role: stage.sceneBody });
  const roomWidth = _toNumber(card.width) - 2 * paddingX;
  assert.ok(width <= roomWidth, `${label}: ${width} in ${roomWidth}`);
  // The number's own row is as high as the room the stack keeps for it.
  const slot = getStyle(figure.closest("[data-widest]")!);
  assert.equal(slot["line-height"], row.height, `${label}: number row`);
  assert.ok(_toNumber(slot["font-size"]) >= 48, label);
  const [name, note] = [".metricLabeldiv1", ".metricDetaildiv1"].map(
    (selector) => {
      return _getRowsHeight(root.querySelector(selector)!);
    },
  );
  const figureHeight = _toNumber(row.height) + 2 * _toNumber(row.margin);
  const height = name + figureHeight + note;
  const roomHeight = _toNumber(card.height) - 2 * paddingY;
  assert.ok(height <= roomHeight, `${label}: ${height} high in ${roomHeight}`);
}

const TYPE_PATCHES: ReadonlyArray<Partial<ResolvedTypeStyle>> = [
  {},
  { letterSpacing: 0.125 },
  { letterSpacing: 0.24 },
  { letterSpacing: 0.4 },
  { lineHeight: 0.8 },
  { lineHeight: 2.4 },
  { lineHeight: 3.5 },
];

test("a decimal number, a long unit and the note stay apart inside the card with any type", () => {
  const rows = BUILT_IN_THEME_IDS.flatMap((themeId) => {
    // The measured fonts refuse rows set closer than their letters are high,
    // for every scene and before a metric is laid out.
    const isMeasured = themeId.endsWith("studio");
    return TYPE_PATCHES.filter((patch) => {
      return !(isMeasured && (patch.lineHeight ?? 1) < 1);
    }).map((patch) => {
      return { themeId, patch };
    });
  });
  rows.forEach(({ themeId, patch }) => {
    const source = _makeTextSource({ themeId, patch });
    [
      { from: 12.5, value: 48.5, precision: 1 },
      { from: -1234.56, value: 987654.25, precision: 2 },
    ].forEach((range) => {
      const plan = _readMetric({ settled: true, unit: LONG_UNIT, ...range });
      _assertInsideCard({
        root: drawFilm({ plan, frames: [89], source }).get(89)!,
        source,
        label: `${themeId} ${JSON.stringify(patch)} ${range.value}`,
      });
    });
  });
});

const LIGHT_CARD = { card: "#ffffff", foreground: "#0f172a" };

/** Themes that lose some colors on the card, though not their text color. */
const LOST_COLOR_ROWS = [
  {
    name: "number-as-light-as-its-card",
    scene: {
      ...LIGHT_CARD,
      mutedForeground: "#475569",
      brandStrong: "#e0ecff",
    },
  },
  {
    name: "names-as-light-as-their-card",
    scene: {
      ...LIGHT_CARD,
      mutedForeground: "#cbd5e1",
      brandStrong: "#1d4ed8",
    },
  },
  {
    name: "clear-card-over-a-dark-field",
    scene: {
      ground: "#0b1220",
      card: "#ffffff00",
      foreground: "#f8fafc",
      mutedForeground: "#334155",
      brandStrong: "#1e3a8a",
    },
    background: "#0b1220",
  },
];

test("everything on a settled card can be read whatever colors a theme picks", () => {
  // Its text and its cards are both white, so no text color can be read.
  const excluded = "white-cards-and-muted-text";
  const colorRows = COLOR_ROWS.filter(propNotEq("name", excluded));
  const rows = [
    ...colorRows.map(({ name, source }) => {
      const { card } = getTheme(source).semantic.color.scene;
      return { name, source, background: card };
    }),
    ...LOST_COLOR_ROWS.map(({ name, scene, background = scene.card }) => {
      const source = makeSource({ semantic: { color: { scene } } });
      return { name, source, background };
    }),
  ];
  rows.forEach(({ name, source, background }) => {
    const plan = _readMetric({ settled: true, unit: "%" });
    const root = drawFilm({ plan, frames: [0], source }).get(0)!;
    [
      { text: LABEL, least: 4.5 },
      { text: "0", least: 3 },
      { text: "%", least: 4.5 },
      { text: NOTE, least: 4.5 },
    ].forEach(({ text, least }) => {
      const ratio = TextContrast.getContrastRatioFromColors({
        foreground: getTextColor(findText({ root, text })!),
        background,
      });
      assert.ok(ratio >= least, `${name}: ${text} at ${ratio}`);
    });
  });
});
