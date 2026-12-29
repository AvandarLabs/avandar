/** Every text of the transfer is whole, in its place and clear of the rest. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { TRANSFER_LAYOUT } from "../PortableWorkTransfer.constants";
import { getLetterBoxFromText } from "./getLetterBoxFromText";
import {
  drawTransfer,
  getBoxGap,
  getCopyTextsFromMarkup,
  getTransferFrameFromMarkup,
  INPUTS,
  isInside,
  THEME_SOURCES,
} from "./transferStage";
import type { Input } from "../PortableWorkTransfer.schema";
import type { Box } from "./transferStage";

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Themes that set lines further apart than the columns are made for. */
const TALL_LINE_HEIGHTS = [
  "data-line-height-2.4",
  "data-line-height-3.5",
  "classic-line-height-12",
  "inter-studio-line-height-2.4",
  "inter-studio-line-height-3.5",
  "inter-studio-line-height-12",
];
const LINE_HEIGHTS = ["data-line-height-0.8", ...TALL_LINE_HEIGHTS];

/** The dense input, each text one repeated character at the same length. */
function _makeFilledInput(character: string): Input {
  const fill = (text: string): string => {
    return character.repeat(text.length);
  };
  const { dense } = INPUTS;
  return {
    ...dense,
    ownerLabel: fill(dense.ownerLabel),
    tools: {
      source: fill(dense.tools.source),
      // Two tools need two names.
      destination: fill(dense.tools.destination).slice(1),
    },
    artifacts: dense.artifacts.map((artifact, index) => {
      return {
        ...artifact,
        // Every work needs its own ID.
        id: `${fill(artifact.id).slice(1)}${index}`,
        label: fill(artifact.label),
      };
    }),
    labels: {
      originals: fill(dense.labels.originals),
      copies: fill(dense.labels.copies),
      portable: fill(dense.labels.portable),
      received: fill(dense.labels.received),
      pending: fill(dense.labels.pending),
      example: fill(dense.labels.example),
    },
  };
}

const TEXT_INPUTS: Record<string, Input> = {
  default: INPUTS.default,
  dense: INPUTS.dense,
  "wide capitals": _makeFilledInput("W"),
  "at signs": _makeFilledInput("@"),
  ideographs: _makeFilledInput("界"),
};

/** Every second frame while copies stand in the folio in Tool B. */
const FRAMES_WHILE_OPEN = Array.from({ length: 12 }, (_, index) => {
  return 125 + 2 * index;
});

/** Loaded and open, carried and closed, unloaded, and left closed. */
const STAGES = [
  { frame: 75.5, transferState: "accepted" },
  { frame: 97, transferState: "accepted" },
  { frame: 150, transferState: "accepted" },
  { frame: 150, transferState: "awaiting-open" },
] as const;

/**
 * The box a text must keep clear. Lines set far apart may use all the room
 * there is, so there it is the box of the letters themselves.
 */
function _getTextBox({
  text,
  themeName,
}: Readonly<{ text: DrawnText; themeName: string }>): Box & { label: string } {
  const { left, top, right, bottom } = TALL_LINE_HEIGHTS.includes(themeName)
    ? getLetterBoxFromText(text)
    : text;
  return { left, top, right, bottom, label: text.label };
}

function _getTexts({
  markup,
  themeName = "classic",
}: Readonly<{ markup: string; themeName?: string }>): Array<
  ReturnType<typeof _getTextBox>
> {
  // A clip only takes paint away, so the whole text is the stricter check.
  return getDrawnStockPaintFromMarkup(
    markup.replaceAll(/ clip-path="[^"]*"/g, ""),
  ).texts.map((text) => {
    return _getTextBox({ text, themeName });
  });
}

/**
 * Every input under the built-in themes, and the longest ones at every line
 * height. The studio fonts hold no ideographs, and refuse them by name.
 */
const CLEARANCE_CASES = [...BUILT_IN, ...LINE_HEIGHTS].flatMap((themeName) => {
  return Object.entries(TEXT_INPUTS)
    .filter(([inputName]) => {
      return LINE_HEIGHTS.includes(themeName)
        ? inputName === "dense" || inputName === "at signs"
        : inputName !== "ideographs" || !/studio/.test(themeName);
    })
    .map(([inputName, input]) => {
      return { themeName, inputName, input };
    });
});

/** Every text is on the canvas and apart from every other. */
function _assertTextsApart({
  texts,
  stage,
}: Readonly<{ texts: ReturnType<typeof _getTexts>; stage: string }>): void {
  texts.forEach((text, index) => {
    const label = `${stage} ${text.label}`;
    assert.ok(text.left >= 0 && text.right <= 960, label);
    assert.ok(text.top >= 0 && text.bottom <= 600, label);
    texts.slice(index + 1).forEach((other) => {
      assert.ok(getBoxGap(text, other) >= 0, `${label} on ${other.label}`);
    });
  });
}

CLEARANCE_CASES.forEach(({ themeName, inputName, input }) => {
  test(`${inputName}: no text crosses another or the canvas under ${themeName}`, () => {
    STAGES.forEach(({ frame, transferState }) => {
      const markup = drawTransfer({
        frame,
        input: { ...input, transferState },
        themeName,
      });
      const texts = _getTexts({ markup, themeName });
      const stage = `f${frame} ${transferState}`;
      _assertTextsApart({ texts, stage });
      // Captions stand over the folio's handle or over the cards beside it,
      // and the footer under the bench.
      const { folio, sourceBench } = getTransferFrameFromMarkup(markup);
      const { row, stackX } = TRANSFER_LAYOUT;
      texts.forEach(({ left, top, right, bottom, label }) => {
        const isBesideFolio = right <= folio.left || left >= stackX;
        const isCaption = bottom <= (isBesideFolio ? row.top : folio.top - 14);
        const isOnCard = top >= folio.top && bottom <= sourceBench.top;
        assert.ok(
          isCaption || isOnCard || top > sourceBench.top,
          `${stage}: ${label} at ${top} to ${bottom}`,
        );
      });
    });
  });
});

CLEARANCE_CASES.forEach(({ themeName, inputName, input }) => {
  test(`${inputName}: the open folio shows every name and ID whole under ${themeName}`, () => {
    // Loaded, then open in Tool B until the last copy is out.
    [75, 75.5, 123, ...FRAMES_WHILE_OPEN].forEach((frame) => {
      const markup = drawTransfer({
        frame,
        input: { ...input, transferState: "accepted" },
        themeName,
      });
      const texts = getCopyTextsFromMarkup(markup);
      assert.equal(texts.length, 2 * input.artifacts.length);
      texts.forEach(({ text, clip }) => {
        assert.ok(
          !clip || isInside({ inner: text, outer: clip }),
          `f${frame}: ${text.label} at ${text.left} to ${text.right}`,
        );
      });
    });
  });
});

[...BUILT_IN, ...LINE_HEIGHTS].forEach((themeName) => {
  test(`a card holds its longest name and ID apart and inside it under ${themeName}`, () => {
    const inputs = [INPUTS.dense, _makeFilledInput("W"), _makeFilledInput("@")];
    inputs.forEach((input) => {
      const markup = drawTransfer({ frame: 150, input, themeName });
      const { copies } = getTransferFrameFromMarkup(markup);
      const texts = getCopyTextsFromMarkup(markup);
      copies.forEach(({ id, card }, index) => {
        const [label, tab] = texts
          .slice(2 * index, 2 * index + 2)
          .map(({ text }) => {
            return _getTextBox({ text, themeName });
          });
        assert.equal(tab.label, id);
        assert.ok(getBoxGap(label, tab) >= 0, id);
        [label, tab].forEach((box) => {
          assert.ok(isInside({ inner: box, outer: card }), box.label);
        });
      });
    });
  });
});

BUILT_IN.forEach((themeName) => {
  test(`authored names and IDs read inside the open folio under ${themeName}`, () => {
    const input = INPUTS.default;
    const markup = drawTransfer({ frame: 75.5, input, themeName });
    const { folio } = getTransferFrameFromMarkup(markup);
    const inside = _getTexts({ markup, themeName }).filter(({ left, top }) => {
      return left >= folio.left && top >= folio.top && top < folio.bottom;
    });
    assert.deepEqual(
      inside.map(({ label }) => {
        return label;
      }),
      input.artifacts.flatMap(({ id, label }) => {
        return [label, id];
      }),
    );
    inside.forEach(({ right, label }) => {
      assert.ok(right <= folio.right, label);
    });
  });
});

BUILT_IN.forEach((themeName) => {
  test(`a name too long for one line of the open folio wraps inside it under ${themeName}`, () => {
    const [first, ...others] = INPUTS.default.artifacts;
    const label = "Quarterly field notes";
    const input = {
      ...INPUTS.default,
      artifacts: [{ ...first, label }, ...others],
    };
    const markup = drawTransfer({ frame: 75.5, input, themeName });
    const { folio } = getTransferFrameFromMarkup(markup);
    const drawn = _getTexts({ markup, themeName }).filter(
      propEq("label", label),
    );
    assert.equal(drawn.length, 2);
    assert.ok(drawn[1].left > folio.left && drawn[1].right <= folio.right);
  });
});

test("a cover refuses entries that its own outline would run over", () => {
  const getReport = (stroke: number) => {
    return getRenderedTextFitReport({
      request: {
        preset: "portable-work-transfer",
        input: INPUTS.default,
        schemaVersion: 1,
      },
      outerSource: getScopedVideoThemeSource({
        // Classic reports a text's own budget only, never its container.
        outer: THEME_SOURCES["inter-studio"],
        inner: {
          patches: [
            { other: { video: { semantic: { stroke: { default: stroke } } } } },
          ],
        },
      }),
      frames: [97],
    });
  };
  assert.equal(getReport(12).ok, true, "half of it ends before the entries");
  const report = getReport(30);
  assert.ok(!report.ok);
  assert.ok(
    report.issues.every(({ slotId }) => {
      return slotId.includes(".cover.");
    }),
  );
});

test("a carried folio shows its cover's text once, and none of its load's", () => {
  const input = INPUTS.dense;
  const markup = drawTransfer({ frame: 97, input });
  const { folio } = getTransferFrameFromMarkup(markup);
  const onFolio = _getTexts({ markup }).filter(({ left, top }) => {
    return left >= folio.left && top > folio.top - 14;
  });
  assert.equal(onFolio.length, 2 * input.artifacts.length);
});

test("authored text keeps its full size under classic", () => {
  const input = INPUTS.default;
  const expected = {
    [input.tools.source]: 20,
    [input.tools.destination]: 20,
    [input.ownerLabel]: 16,
    [input.labels.originals]: 16,
    [input.labels.portable]: 16,
    [input.artifacts[0].label]: 14,
    [input.artifacts[0].id]: 12,
  };
  const markup = drawTransfer({ frame: 97, input });
  Object.entries(expected).forEach(([text, size]) => {
    const sizes = [
      ...markup.matchAll(
        new RegExp(`<text[^>]*aria-label="${text}"[^>]*>`, "g"),
      ),
    ].map(([tag]) => {
      return Number(tag.match(/font-size="([^"]+)"/)?.[1]);
    });
    assert.ok(sizes.length > 0, text);
    assert.ok(
      sizes.every((drawn) => {
        return drawn === size;
      }),
      `${text}: ${sizes.join(" ")}`,
    );
  });
});
