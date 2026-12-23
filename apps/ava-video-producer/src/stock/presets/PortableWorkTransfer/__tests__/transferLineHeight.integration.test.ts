/** A theme's line height is kept wherever a label has room for it. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { TRANSFER_LAYOUT } from "../PortableWorkTransfer.constants";
import { getLetterBoxFromText } from "./getLetterBoxFromText";
import {
  drawTransfer,
  getTransferFrameFromMarkup,
  INPUTS,
  isInside,
} from "./transferStage";
import type { Input } from "../PortableWorkTransfer.schema";
import type { Box } from "./transferStage";

/** Every caption on two lines or more, with one name that needs two. */
const TWO_LINES: Input = {
  ...INPUTS.default,
  ownerLabel: "REGIONAL FIELD TEAM LEAD",
  tools: {
    source: "NORTHERN MAPPING OFFICE",
    destination: "COMMUNITY MAPPING MUSEUM",
  },
  artifacts: [
    { id: "a", label: "Quarterly field notes", kind: "note" },
    { id: "b", label: "Activity sheet", kind: "sheet" },
  ],
  labels: {
    originals: "Retained originals stay in Tool A",
    copies: "MATCHING COPIES IN AN OPEN FOLIO",
    portable: "PORTABLE WORK IN A CLOSED FOLIO",
    received: "OPENED AND READ AT DESTINATION",
    pending: "WAITING TO BE OPENED IN TOOL B",
    example: "Fictional portability principle",
  },
};
const TABS_OFF: Input = { ...INPUTS.dense, showIdentityTabs: false };

/** Loaded, open in Tool B, closed, unloaded, and left closed. */
const STAGES = [
  { frame: 75.5, transferState: "accepted" },
  { frame: 123, transferState: "accepted" },
  { frame: 97, transferState: "accepted" },
  { frame: 150, transferState: "accepted" },
  { frame: 150, transferState: "awaiting-open" },
] as const;

function _drawTexts(
  stage: Readonly<{ frame: number; input: Input; themeName: string }>,
): {
  markup: string;
  texts: DrawnText[];
} {
  const markup = drawTransfer(stage);
  // A clip only takes paint away, and would hide where a text really ends.
  const whole = markup.replaceAll(/ clip-path="[^"]*"/g, "");
  return { markup, texts: getDrawnStockPaintFromMarkup(whole).texts };
}

/** Distance between a text's baselines, as a share of its type size. */
function _getLineHeight({ lines, fontSize }: DrawnText): number | undefined {
  const [first, second] = lines.map(({ baselineY }) => {
    return baselineY ?? Number.NaN;
  });
  return second === undefined ? undefined : (second - first) / fontSize;
}

/** How often each text is drawn on several lines at a line height. */
function _countKept({
  texts,
  lineHeight,
}: Readonly<{
  texts: readonly DrawnText[];
  lineHeight: number;
}>): Record<string, number> {
  return texts.reduce<Record<string, number>>((counts, text) => {
    const drawn = _getLineHeight(text);
    const isKept = drawn !== undefined && Math.abs(drawn - lineHeight) < 0.0001;
    return isKept
      ? { ...counts, [text.label]: (counts[text.label] ?? 0) + 1 }
      : counts;
  }, {});
}

const { labels, tools, ownerLabel } = TWO_LINES;
const NAME = TWO_LINES.artifacts[0].label;
/** The captions that stand still, all with room for two lines at 2.4. */
const FIXED = {
  [tools.source]: 1,
  [tools.destination]: 1,
  [ownerLabel]: 1,
  [labels.originals]: 1,
};

["data-line-height-2.4", "inter-studio-line-height-2.4"].forEach(
  (themeName) => {
    test(`names and captions with room keep a line height of 2.4 under ${themeName}`, () => {
      const captions = [
        labels.copies,
        labels.portable,
        labels.portable,
        labels.received,
        labels.pending,
      ];
      STAGES.forEach(({ frame, transferState }, index) => {
        const input = { ...TWO_LINES, transferState };
        const { texts } = _drawTexts({ frame, input, themeName });
        const kept = _countKept({ texts, lineHeight: 2.4 });
        const caption = frame === 123 ? undefined : captions[index];
        const stage = `f${frame} ${transferState}`;
        Object.entries({
          ...FIXED,
          ...(caption ? { [caption]: 1 } : {}),
        }).forEach(([label, count]) => {
          assert.equal(kept[label], count, `${stage}: ${label}`);
        });
        // The original, and its copy on a card or on the cover.
        assert.ok(kept[NAME] >= 1, `${stage}: ${NAME}`);
        const drawn = texts.filter(({ label, lines }) => {
          return label === NAME && lines.length > 1;
        });
        assert.equal(kept[NAME], drawn.length, `${stage}: ${NAME}`);
      });
    });
  },
);

test("a two-line name keeps the baselines its theme asks for, card and cover", () => {
  const themeName = "data-line-height-2.4";
  [75.5, 97, 123].forEach((frame) => {
    const { texts } = _drawTexts({ frame, input: TWO_LINES, themeName });
    const baselines = texts
      .filter(({ label }) => {
        return label === NAME;
      })
      .map(({ lines }) => {
        return lines.map(({ baselineY }) => {
          return Number(baselineY?.toFixed(3));
        });
      });
    assert.deepEqual(
      baselines,
      [
        [225, 258.6],
        [225, 258.6],
      ],
      `f${frame}`,
    );
  });
});

["data-line-height-3.5", "inter-studio-line-height-3.5"].forEach(
  (themeName) => {
    test(`a name uses the room its hidden ID leaves under ${themeName}`, () => {
      const input = { ...TWO_LINES, showIdentityTabs: false };
      [75.5, 97, 150].forEach((frame) => {
        const { texts } = _drawTexts({ frame, input, themeName });
        const names = texts.filter(({ label, lines }) => {
          return label === NAME && lines.length > 1;
        });
        assert.ok(names.length > 0);
        assert.equal(
          _countKept({ texts, lineHeight: 3.5 })[NAME],
          names.length,
          `f${frame}`,
        );
      });
    });
  },
);

/** Tops of the shapes and texts that stand under a text, and box ends. */
function _getLimits({
  text,
  others,
  markup,
}: Readonly<{ text: Box; others: readonly Box[]; markup: string }>): number[] {
  const { folio, cover, copies, originals } =
    getTransferFrameFromMarkup(markup);
  const captionTops = others
    .filter(({ top, bottom }) => {
      return top > 90 && bottom < TRANSFER_LAYOUT.row.top;
    })
    .map(({ top }) => {
      return top;
    });
  if (text.top < 60) {
    // Every caption of the upper row stops over the lower row.
    return captionTops;
  }
  if (text.bottom < TRANSFER_LAYOUT.row.top) {
    const isOverFolio = text.left >= folio.left && text.left < folio.right;
    return [isOverFolio ? folio.top - 14 : TRANSFER_LAYOUT.row.top];
  }
  const isClosed = cover?.right === folio.right;
  const boxes = [
    ...(cover && isClosed ? [cover] : []),
    ...[...(isClosed ? [] : copies), ...originals].map(({ card }) => {
      return card;
    }),
  ].filter((box) => {
    const inner = { ...text, bottom: text.top };
    return isInside({ inner, outer: box });
  });
  const below = others.filter(({ left, right, top }) => {
    return top > text.top && left < text.right && right > text.left;
  });
  return [
    ...boxes.map(({ bottom }) => {
      return bottom;
    }),
    ...below.map(({ top }) => {
      return top;
    }),
  ];
}

/**
 * Bare canvas between a text's letters and what stands under them: one unit,
 * less what the paint reader adds by rounding its boxes outward.
 */
const LEAST_ROOM = 0.95;
/**
 * Room a text may leave unused: that canvas, half the line of the folio's
 * handle, and what a lowercase ID leaves free of the room for its capitals.
 */
const MOST_UNUSED = 3.5;

[
  { themeName: "data-line-height-2.4", lineHeight: 2.4 },
  { themeName: "data-line-height-3.5", lineHeight: 3.5 },
  { themeName: "classic-line-height-12", lineHeight: 12 },
  { themeName: "inter-studio-line-height-2.4", lineHeight: 2.4 },
  { themeName: "inter-studio-line-height-3.5", lineHeight: 3.5 },
  { themeName: "inter-studio-line-height-12", lineHeight: 12 },
].forEach(({ themeName, lineHeight }) => {
  test(`lines move together only until their text fits under ${themeName}`, () => {
    [INPUTS.dense, TABS_OFF, TWO_LINES].forEach((shape) => {
      STAGES.forEach(({ frame, transferState }) => {
        const input = { ...shape, transferState };
        const { markup, texts } = _drawTexts({ frame, input, themeName });
        const boxes = texts.map(getLetterBoxFromText);
        texts.forEach((text, index) => {
          const drawn = _getLineHeight(text);
          if (drawn === undefined) {
            return;
          }
          const others = boxes.filter((_, other) => {
            return other !== index;
          });
          const { bottom } = boxes[index];
          const limits = _getLimits({ text: boxes[index], others, markup });
          const room = Math.min(...limits) - bottom;
          const label = `f${frame} ${transferState} ${text.label}: ${drawn}`;
          assert.ok(room >= LEAST_ROOM, `${label} has only ${room}`);
          assert.ok(drawn < lineHeight + 0.0001, label);
          assert.ok(
            drawn > lineHeight - 0.0001 || room <= MOST_UNUSED,
            `${label} leaves ${room} unused`,
          );
        });
      });
    });
  });
});

["data-line-height-3.5", "inter-studio-line-height-3.5"].forEach(
  (themeName) => {
    test(`a caption keeps its lines still while the others change under ${themeName}`, () => {
      // Only one of the lower captions has an accent over its capitals.
      const input = {
        ...TWO_LINES,
        labels: { ...labels, received: "ÉÈÊ OPENED AND READ AT DESTINATION" },
      };
      const heights = [0, 50, 75.5, 97, 123, 150].map((frame) => {
        const { texts } = _drawTexts({ frame, input, themeName });
        const boxes = texts.map(getLetterBoxFromText);
        const [upper, lower] = [40, 114].map((baseline) => {
          return boxes.filter((_, index) => {
            return texts[index].lines[0].baselineY === baseline;
          });
        });
        assert.deepEqual([upper.length, lower.length], [3, 2]);
        upper.forEach(({ bottom }) => {
          lower.forEach(({ top }) => {
            assert.ok(bottom < top, `f${frame}: ${bottom} on ${top}`);
          });
        });
        return Object.keys(FIXED).map((label) => {
          const text = texts.find((drawn) => {
            return drawn.label === label;
          });
          return text && _getLineHeight(text);
        });
      });
      heights.forEach((drawn) => {
        assert.deepEqual(drawn, heights[0]);
      });
    });
  },
);

test("a name keeps its lines apart alike over a lowercase and an uppercase ID", () => {
  const { label } = INPUTS.dense.artifacts[0];
  const input: Input = {
    ...INPUTS.default,
    artifacts: [
      { id: "new", label, kind: "note" },
      { id: "NEW", label, kind: "note" },
    ],
  };
  [75.5, 97].forEach((frame) => {
    const { texts } = _drawTexts({
      frame,
      input,
      themeName: "inter-studio-line-height-3.5",
    });
    const heights = texts
      .filter((text) => {
        return text.label === label;
      })
      .map((text) => {
        return _getLineHeight(text)?.toFixed(6);
      });
    assert.equal(heights.length, 4);
    assert.equal(heights[0], heights[1], `f${frame}: originals`);
    assert.equal(heights[2], heights[3], `f${frame}: copies`);
  });
});

test("text stops over the outlines under it, however thick they are", () => {
  const themeName = "heavy-tall-lines";
  const { top } = TRANSFER_LAYOUT.row;
  [75.5, 97, 150].forEach((frame) => {
    const { markup, texts } = _drawTexts({ frame, input: TABS_OFF, themeName });
    const boxes = texts.map(getLetterBoxFromText);
    const { folio, originals } = getTransferFrameFromMarkup(markup);
    // An original's outline is 6 units wide while it lights up.
    originals.forEach(({ card }) => {
      const names = boxes.filter((box) => {
        const inner = { ...box, bottom: box.top };
        return isInside({ inner, outer: card });
      });
      assert.equal(names.length, 1);
      assert.ok(names[0].bottom < card.bottom - 3, `f${frame}`);
    });
    // The handle's line is 9 units wide.
    const captions = boxes.filter((box) => {
      return box.top > 90 && box.top < top;
    });
    assert.equal(captions.length, 2);
    captions.forEach(({ left, bottom }) => {
      const isOverFolio = left > folio.left && left < folio.right;
      const end = isOverFolio ? folio.top - 14 - 4.5 : top - 3;
      assert.ok(bottom < end, `f${frame}: ${bottom} on ${end}`);
    });
  });
});
