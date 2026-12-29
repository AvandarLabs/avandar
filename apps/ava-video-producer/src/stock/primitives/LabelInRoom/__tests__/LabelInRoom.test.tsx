import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getLastBaselineRise } from "../getLastBaselineRise";
import { LabelInRoom } from "../LabelInRoom";
import { useLabelInRoom } from "../useLabelInRoom";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

const FONT_SIZE = 14;
const FIRST_BASELINE = 100;
/** Two lines of plain capitals and one descender in a 100 unit column. */
const TWO_LINES = "REGIONAL FIELD Ag";

function _makeSource({
  themeId,
  lineHeight,
}: Readonly<{ themeId: string; lineHeight?: number }>): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
      patches: lineHeight
        ? [
            {
              other: {
                video: {
                  semantic: { text: { graphic: { data: { lineHeight } } } },
                },
              },
            },
          ]
        : [],
    }),
    overrideIds: [],
  });
}

function _draw({
  bottom,
  text = TWO_LINES,
  ...theme
}: Readonly<{
  bottom: number;
  text?: string;
  themeId: string;
  lineHeight?: number;
}>): DrawnText {
  const markup = renderToStaticMarkup(
    <VideoThemeProvider source={_makeSource(theme)} element="none">
      <svg>
        <LabelInRoom
          text={text}
          x={40}
          y={FIRST_BASELINE}
          width={110}
          fontSize={FONT_SIZE}
          maxLines={3}
          bottom={bottom}
          fit={{ slotId: "label", fieldPath: ["label"] }}
        />
      </svg>
    </VideoThemeProvider>,
  );
  return getDrawnStockPaintFromMarkup(markup).texts[0];
}

/** Distance between the baselines, as a share of the type size. */
function _getLineHeight({ lines }: DrawnText): number {
  const [first, second] = lines.map(({ baselineY }) => {
    return baselineY ?? Number.NaN;
  });
  return (second - first) / FONT_SIZE;
}

/** How far "g" hangs under the last baseline in each theme's font. */
function _getDescent(themeId: string): number {
  const { lines, bottom } = _draw({ bottom: 600, themeId });
  return themeId === "classic"
    ? 0.21 * FONT_SIZE
    : bottom - (lines[1].baselineY ?? Number.NaN);
}

["classic", "inter-studio"].forEach((themeId) => {
  [1.6, 2.4, 3.5].forEach((lineHeight) => {
    /** The least room the theme's line height needs. */
    const getLeastBottom = (): number => {
      return FIRST_BASELINE + FONT_SIZE * lineHeight + _getDescent(themeId);
    };

    test(`a label that just fits keeps a line height of ${lineHeight} under ${themeId}`, () => {
      const drawn = _draw({ bottom: getLeastBottom(), themeId, lineHeight });
      assert.equal(drawn.lines.length, 2);
      assert.ok(Math.abs(_getLineHeight(drawn) - lineHeight) < 1e-6);
    });

    test(`a label just over its room is tightened by no more than that at ${lineHeight} under ${themeId}`, () => {
      const excess = 0.5;
      const drawn = _draw({
        bottom: getLeastBottom() - excess,
        themeId,
        lineHeight,
      });
      const tightened = (lineHeight - _getLineHeight(drawn)) * FONT_SIZE;
      // The font's own ink and the paint reader's differ by a hair.
      assert.ok(Math.abs(tightened - excess) < 0.05, `by ${tightened}`);
    });
  });

  test(`capitals need no room under their last baseline under ${themeId}`, () => {
    const rise = 3.5 * FONT_SIZE;
    const capitals = { text: "WWWWWW WWWWWW", themeId, lineHeight: 3.5 };
    const getRise = (bottom: number): number => {
      const drawn = _draw({ ...capitals, bottom });
      assert.equal(drawn.lines.length, 2);
      return _getLineHeight(drawn) * FONT_SIZE;
    };
    // The edge of a round letter hangs under the baseline by half a unit.
    assert.ok(Math.abs(getRise(FIRST_BASELINE + rise + 0.5) - rise) < 1e-6);
    const tightened = getRise(FIRST_BASELINE + rise - 1);
    assert.ok(tightened < rise && tightened > rise - 1.5, `${tightened}`);
  });

  test(`a label's lines never come closer than 1.3 under ${themeId}`, () => {
    const drawn = _draw({ bottom: 101, themeId, lineHeight: 3.5 });
    assert.ok(Math.abs(_getLineHeight(drawn) - 1.3) < 1e-6);
  });
});

test("a line height tighter than 1.3 is kept in any room", () => {
  const drawn = _draw({ bottom: 101, themeId: "classic", lineHeight: 0.8 });
  assert.ok(Math.abs(_getLineHeight(drawn) - 0.8) < 1e-6);
});

test("the room under a label changes nothing about a label on one line", () => {
  const options = { text: "Ag", themeId: "classic", lineHeight: 3.5 };
  assert.deepEqual(
    _draw({ ...options, bottom: 101 }),
    _draw({ ...options, bottom: 600 }),
  );
});

test("preflight names the field of a label that no line height can fit", () => {
  assert.throws(() => {
    return _draw({ bottom: 600, text: "W".repeat(40), themeId: "classic" });
  }, /label.*line/u);
});

/** Prints how far the last baseline is said to be under the first. */
function RiseProbe({ text }: Readonly<{ text: string }>): ReactNode {
  const fitted = useLabelInRoom({
    text,
    x: 50,
    y: FIRST_BASELINE,
    width: 100,
    fontSize: FONT_SIZE,
    maxLines: 2,
    bottom: 600,
    fit: { slotId: "label", fieldPath: ["label"] },
  });
  return <i>{fitted ? getLastBaselineRise(fitted) : "none"}</i>;
}

[
  { text: TWO_LINES, numSteps: 1 },
  { text: "Ag", numSteps: 0 },
  { text: "", numSteps: 0 },
].forEach(({ text, numSteps }) => {
  test(`the last baseline of "${text}" is ${numSteps} line under the first`, () => {
    const markup = renderToStaticMarkup(
      <VideoThemeProvider
        source={_makeSource({ themeId: "classic", lineHeight: 2.4 })}
        element="none"
      >
        <RiseProbe text={text} />
      </VideoThemeProvider>,
    );
    const rise = Number(markup.match(/<i>(.*?)<\/i>/)?.[1]);
    assert.ok(Math.abs(rise - numSteps * 2.4 * FONT_SIZE) < 1e-6);
  });
});
