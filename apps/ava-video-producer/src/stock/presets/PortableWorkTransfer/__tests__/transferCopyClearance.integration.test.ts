/** Every text of the transfer is whole, in its place and clear of the rest. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  drawTransfer,
  getBoxGap,
  getTransferFrameFromMarkup,
  INPUTS,
} from "./transferStage";
import type { Input } from "../PortableWorkTransfer.schema";
import type { Box } from "./transferStage";

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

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
    artifacts: dense.artifacts.map((artifact) => {
      return { ...artifact, label: fill(artifact.label) };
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

/** Loaded and open, carried and closed, unloaded, and left closed. */
const STAGES = [
  { frame: 75.5, transferState: "accepted" },
  { frame: 97, transferState: "accepted" },
  { frame: 150, transferState: "accepted" },
  { frame: 150, transferState: "awaiting-open" },
] as const;

function _getTexts(markup: string): Array<Box & { label: string }> {
  // A clip only takes paint away, so the whole text is the stricter check.
  return getDrawnStockPaintFromMarkup(
    markup.replaceAll(/ clip-path="[^"]*"/g, ""),
  ).texts.map(({ left, top, right, bottom, label }: DrawnText) => {
    return { left, top, right, bottom, label };
  });
}

/** The studio fonts hold no ideographs, and refuse them by name. */
const CLEARANCE_CASES = BUILT_IN.flatMap((themeName) => {
  return Object.entries(TEXT_INPUTS)
    .filter(([inputName]) => {
      return inputName !== "ideographs" || !/studio/.test(themeName);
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
      const texts = _getTexts(markup);
      const stage = `f${frame} ${transferState}`;
      _assertTextsApart({ texts, stage });
      // Captions stand over the folio's handle, the footer under the bench.
      const { folio, sourceBench } = getTransferFrameFromMarkup(markup);
      texts.forEach(({ top, bottom, label }) => {
        const isCaption = bottom <= folio.top - 14;
        const isOnCard = top >= folio.top && bottom <= sourceBench.top;
        assert.ok(
          isCaption || isOnCard || top > sourceBench.top,
          `${stage}: ${label} at ${top} to ${bottom}`,
        );
      });
    });
  });
});

BUILT_IN.forEach((themeName) => {
  test(`authored names and IDs read inside the open folio under ${themeName}`, () => {
    const input = INPUTS.default;
    const markup = drawTransfer({ frame: 75.5, input, themeName });
    const { folio } = getTransferFrameFromMarkup(markup);
    const inside = _getTexts(markup).filter(({ left, top }) => {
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
    const drawn = _getTexts(markup).filter((text) => {
      return text.label === label;
    });
    assert.equal(drawn.length, 2);
    assert.ok(drawn[1].left > folio.left && drawn[1].right <= folio.right);
  });
});

test("a carried folio shows its cover's text once, and none of its load's", () => {
  const input = INPUTS.dense;
  const { folio } = getTransferFrameFromMarkup(
    drawTransfer({ frame: 97, input }),
  );
  const onFolio = _getTexts(drawTransfer({ frame: 97, input })).filter(
    ({ left, top }) => {
      return left >= folio.left && top > folio.top - 14;
    },
  );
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
