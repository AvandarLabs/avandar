/** Letters a theme sets apart stay in the label's own column. */
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getConservativeWidthFromText } from "../../../text/getConservativeWidthFromText";
import { PaintedFitText } from "../../FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../getPaintedWidthFromLayout";
import { useLabelInRoom } from "../useLabelInRoom";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

const FONT_SIZE = 14;
const WIDTH = 150;
const FIRST_BASELINE = 100;

type ThemeOptions = {
  letterSpacing?: number;
  lineHeight?: number;
  themeId?: string;
};
type LabelOptions = ThemeOptions & {
  text: string;
  /** Where the room under the label ends, far below unless it matters. */
  bottom?: number;
};

/** One line of a drawn label and the space after each of its letters. */
type DrawnLabel = { lines: string[]; spacing: number; painted: number };

function _makeSource({
  themeId = "classic",
  letterSpacing,
  lineHeight,
}: Readonly<ThemeOptions>): VideoThemeSource {
  const data = {
    ...(letterSpacing === undefined ? {} : { letterSpacing }),
    ...(lineHeight === undefined ? {} : { lineHeight }),
  };
  return VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
      patches: [
        { other: { video: { semantic: { text: { graphic: { data } } } } } },
      ],
    }),
    overrideIds: [],
  });
}

/** Draws a label, and prints how wide it is said to be painted. */
function LabelProbe({
  text,
  bottom = 600,
}: Readonly<Pick<LabelOptions, "text" | "bottom">>): ReactNode {
  const fitted = useLabelInRoom({
    text,
    x: 40,
    y: FIRST_BASELINE,
    width: WIDTH,
    fontSize: FONT_SIZE,
    maxLines: 3,
    bottom,
    fit: { slotId: "label", fieldPath: ["label"] },
  });
  return (
    <svg>
      <PaintedFitText fitted={fitted} />
      <desc>{fitted ? getPaintedWidthFromLayout(fitted) : "none"}</desc>
    </svg>
  );
}

function _draw({ text, bottom, ...theme }: Readonly<LabelOptions>): DrawnLabel {
  const markup = renderToStaticMarkup(
    <VideoThemeProvider source={_makeSource(theme)} element="none">
      <LabelProbe text={text} bottom={bottom} />
    </VideoThemeProvider>,
  );
  return {
    lines: [...markup.matchAll(/<tspan[^>]*>([^<]*)/g)].map(([, line]) => {
      return line;
    }),
    spacing: Number(markup.match(/ letter-spacing="([^"]*)"/)?.[1] ?? 0),
    painted: Number(markup.match(/<desc>(.*?)<\/desc>/)?.[1]),
  };
}

/** A line's letters in Arial, each with the space a browser sets after it. */
function _getLineWidth({
  line,
  spacing,
}: Readonly<{ line: string; spacing: number }>): number {
  const width = getConservativeWidthFromText({
    text: line,
    fontSize: FONT_SIZE,
  });
  return width + line.length * spacing;
}

function _getWidestLine({ lines, spacing }: Readonly<DrawnLabel>): number {
  return Math.max(
    ...lines.map((line) => {
      return _getLineWidth({ line, spacing });
    }),
  );
}

const TEXTS = [
  "Correction received",
  "I would like to speak privately",
  "Unquestionably interpretation",
  "WWWWWWWWW WWWWWWWWW WWWWWWWWW",
  "W".repeat(27),
];

TEXTS.forEach((text) => {
  [0.05, 0.2, 0.4].forEach((letterSpacing) => {
    test(`letters ${letterSpacing} em apart stay in their column: ${text}`, () => {
      const drawn = _draw({ text, letterSpacing });
      assert.ok(_getWidestLine(drawn) <= WIDTH + 0.01);
      assert.ok(drawn.spacing <= letterSpacing * FONT_SIZE + 1e-6);
      assert.ok(drawn.lines.length <= 3);
    });

    test(`no more words are broken for letters ${letterSpacing} em apart: ${text}`, () => {
      const getPieces = (options: Readonly<LabelOptions>): number => {
        return _draw(options).lines.join(" ").split(" ").length;
      };
      assert.equal(getPieces({ text, letterSpacing }), getPieces({ text }));
    });
  });
});

test("words move to more lines before their letters move closer", () => {
  const text = "Correction due";
  assert.equal(_draw({ text }).lines.length, 1);
  assert.deepEqual(_draw({ text, letterSpacing: 0.4 }), {
    lines: ["Correction", "due"],
    spacing: 5.6,
    painted: _getLineWidth({ line: "Correction", spacing: 5.6 }),
  });
});

/** The least room that two lines take, the last one without any tails. */
function _getTwoLineBottom(lineHeight: number): number {
  return FIRST_BASELINE + (lineHeight + 0.03) * FONT_SIZE;
}

[
  // Lines a theme sets further apart can still come as close as 1.3.
  { lineHeight: undefined, closest: 1.3 },
  { lineHeight: 3.5, closest: 1.3 },
  { lineHeight: 0.8, closest: 0.8 },
].forEach(({ lineHeight, closest }) => {
  const label = { text: "Correction due", letterSpacing: 0.4, lineHeight };

  test(`words move to a line there is just room for at a line height of ${lineHeight ?? "its own"}`, () => {
    const bottom = _getTwoLineBottom(closest) + 0.01;
    const drawn = _draw({ ...label, bottom });
    assert.deepEqual(drawn.lines, ["Correction", "due"]);
    assert.equal(drawn.spacing, 5.6);
  });

  test(`letters move closer when a line more has no room at a line height of ${lineHeight ?? "its own"}`, () => {
    const bottom = _getTwoLineBottom(closest) - 0.01;
    const drawn = _draw({ ...label, bottom });
    assert.deepEqual(drawn.lines, ["Correction due"]);
    assert.ok(drawn.spacing > 0 && drawn.spacing < 5.6, `${drawn.spacing}`);
    assert.ok(Math.abs(_getWidestLine(drawn) - WIDTH) < 0.01);
  });
});

test("a label keeps the lines it needs anyway where there is no room", () => {
  TEXTS.forEach((text) => {
    const room = { text, bottom: FIRST_BASELINE + 1 };
    const drawn = _draw({ ...room, letterSpacing: 0.4 });
    assert.equal(drawn.lines.length, _draw(room).lines.length, text);
    assert.ok(_getWidestLine(drawn) <= WIDTH + 0.01, text);
  });
});

test("letters of a long word move closer only as far as the column takes", () => {
  const drawn = _draw({ text: "Unquestionably", letterSpacing: 0.4 });
  assert.deepEqual(drawn.lines, ["Unquestionably"]);
  assert.ok(drawn.spacing > 0 && drawn.spacing < 5.6, `${drawn.spacing}`);
  assert.ok(Math.abs(_getWidestLine(drawn) - WIDTH) < 0.01);
});

test("a label breaks where its letters have to move closer the least", () => {
  const text = "in interpretation";
  assert.deepEqual(_draw({ text }).lines, [text]);
  const drawn = _draw({ text, letterSpacing: 0.4 });
  assert.deepEqual(drawn.lines, ["in", "interpretation"]);
  assert.ok(drawn.spacing < 5.6, `${drawn.spacing}`);
  assert.ok(Math.abs(_getWidestLine(drawn) - WIDTH) < 0.01);
});

TEXTS.forEach((text) => {
  test(`letters no further apart than usual break as they always did: ${text}`, () => {
    const { lines } = _draw({ text });
    [0, -0.05, -0.1].forEach((letterSpacing) => {
      const drawn = _draw({ text, letterSpacing });
      assert.deepEqual(drawn.lines, lines);
      assert.ok(Math.abs(drawn.spacing - letterSpacing * FONT_SIZE) < 1e-6);
      // Closer letters are counted at their usual distance, never too narrow.
      assert.equal(drawn.painted, _getWidestLine({ ...drawn, spacing: 0 }));
    });
  });
});

test("a measured font keeps the theme's letter spacing or refuses the label", () => {
  const theme = { themeId: "inter-studio", letterSpacing: 0.4 };
  const near = _draw({ text: "Correction", themeId: "inter-studio" });
  const apart = _draw({ text: "Correction", ...theme });
  // The gaps between ten letters.
  const added = apart.painted - near.painted;
  assert.ok(Math.abs(added - 9 * 0.4 * FONT_SIZE) < 0.05, `${added}`);
  assert.throws(() => {
    return _draw({ text: "W".repeat(27), ...theme });
  }, /label.*line/u);
});

test("a measured font's letters move closer when a line more has no room", () => {
  const label = {
    text: "Correction received",
    themeId: "inter-studio",
    letterSpacing: 0.4,
  };
  const bottom = FIRST_BASELINE + 5;
  const [free, near, plain] = [
    _draw(label),
    _draw({ ...label, bottom }),
    _draw({ ...label, bottom, letterSpacing: 0 }),
  ];
  // Two lines are narrower than the column, and one line now fills it.
  assert.ok(free.painted < WIDTH - 10, `${free.painted}`);
  assert.ok(near.painted > plain.painted + 10, `${near.painted}`);
  assert.ok(near.painted <= WIDTH && near.painted > WIDTH - 0.5);
});

test("a label without words is not wide", () => {
  assert.equal(_draw({ text: "", letterSpacing: 0.4 }).painted, 0);
});
