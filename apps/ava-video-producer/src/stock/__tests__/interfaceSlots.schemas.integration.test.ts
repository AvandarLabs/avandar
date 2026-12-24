import assert from "node:assert/strict";
import test from "node:test";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { dotMatrixInputSchema } from "../presets/DotMatrix/DotMatrix.schema";
import { statusCycleInputSchema } from "../presets/StatusCycle/StatusCycle.schema";
import { stockContracts } from "../registry/stockContracts";
import { createGraphicTextPatch } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import type { StockRequest } from "../contracts/StockContract.types";

[0, 101].forEach((total) => {
  test(`Dot Matrix preserves cohort sum boundary ${total}`, () => {
    const input = {
      ...stockContracts["dot-matrix"].defaultInput,
      groups: [
        { label: "a", value: total ? 100 : 0, selected: true },
        { label: "b", value: total ? 1 : 0, selected: false },
      ],
    };
    [dotMatrixInputSchema].forEach((schema) => {
      const result = schema.safeParse(input);
      assert.equal(result.success, false);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["groups"],
            message: "The cohort must contain 1 to 100 authored examples.",
          },
        ]);
      }
    });
  });
});

test("Status Cycle preserves exact minimum state spacing", () => {
  [11, 12].forEach((spacing) => {
    const input = {
      ...stockContracts["status-cycle"].defaultInput,
      states: [
        { label: "a", detail: "a", at: 12 },
        { label: "b", detail: "b", at: 12 + spacing },
      ],
    };
    [statusCycleInputSchema].forEach((schema) => {
      const result = schema.safeParse(input);
      assert.equal(result.success, spacing === 12);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["states"],
            message:
              "States must arrive in authored order at least twelve frames apart.",
          },
        ]);
      }
    });
  });
});

test("structural interfaces retain authored character limits", () => {
  const cases = [
    [
      "dot-matrix",
      { ...stockContracts["dot-matrix"].defaultInput, heading: "x".repeat(53) },
    ],
    [
      "stagger-cards",
      {
        ...stockContracts["stagger-cards"].defaultInput,
        cards: [
          { label: "x".repeat(15), detail: "ok", color: "$color.accent" },
        ],
      },
    ],
    [
      "word-reveal",
      { words: [{ word: "x".repeat(7), accented: false }], showArrow: false },
    ],
    [
      "status-cycle",
      {
        ...stockContracts["status-cycle"].defaultInput,
        states: [
          { label: "x".repeat(15), detail: "ok", at: 12 },
          { label: "ok", detail: "ok", at: 24 },
        ],
      },
    ],
  ] as const;
  cases.forEach(([preset, input]) => {
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
  });
});

function _interfaceWitnesses(value: string) {
  const dots = stockContracts["dot-matrix"].defaultInput;
  const cards = stockContracts["stagger-cards"].defaultInput;
  const words = stockContracts["word-reveal"].defaultInput;
  const status = stockContracts["status-cycle"].defaultInput;
  return [
    [{ preset: "dot-matrix", input: { ...dots, heading: value } }, "heading"],
    [
      { preset: "stagger-cards", input: { ...cards, heading: value } },
      "heading",
    ],
    [
      {
        preset: "word-reveal",
        input: {
          ...words,
          words: [{ ...words.words[0]!, word: value }, ...words.words.slice(1)],
        },
      },
      "words.0.word",
    ],
    [
      {
        preset: "status-cycle",
        input: {
          ...status,
          states: status.states.map((state, index) => {
            return index === 2 ? { ...state, detail: value } : state;
          }),
        },
      },
      "states.2.detail",
    ],
  ] as const satisfies ReadonlyArray<readonly [StockRequest, string]>;
}

_interfaceWitnesses("مرحبا").forEach(([request, slotId]) => {
  test(`${request.preset} refuses unsupported script on ${slotId}`, () => {
    const result = exerciseBatch01Paint(request, [], 150, "figtree-studio");
    assert.equal(result.report.ok, false);
    assert.partialDeepStrictEqual(result.report.issues, [
      { slotId, field: `input.${slotId}`, reason: "unsupported-sequence" },
    ]);
    assert.throws(
      result.draw,
      new RegExp(`${slotId.replaceAll(".", "\\.")}: unsupported-sequence`, "u"),
    );
  });
});

_interfaceWitnesses("Ĕ").forEach(([request, slotId]) => {
  test(`${request.preset} reports the missing glyph, source range, and authored field`, () => {
    const result = exerciseBatch01Paint(request, [], 150, "figtree-studio");
    assert.equal(result.report.ok, false);
    assert.partialDeepStrictEqual(result.report.issues, [
      {
        slotId,
        field: `input.${slotId}`,
        reason: "missing-glyph",
        codePoint: 276,
      },
    ]);
    const frameReport = getRenderedTextFitReport({
      request,
      outerSource: result.source,
      frames: [150],
    });
    assert.partialDeepStrictEqual(frameReport.issues, [
      {
        slotId,
        reason: "missing-glyph",
        codepoint: 276,
        start: 0,
        end: 1,
      },
    ]);
    assert.throws(
      result.draw,
      new RegExp(`${slotId.replaceAll(".", "\\.")}: missing-glyph`, "u"),
    );
  });
});

test("Status Cycle paints the 200 px Classic footnote and refuses the curated run status", () => {
  const request = { preset: "status-cycle" } as const;
  const patches = [createGraphicTextPatch({ footnote: { size: 200 } })];
  const classic = exerciseBatch01Paint(request, patches, 150, "classic");
  assert.equal(classic.report.ok, true, JSON.stringify(classic.report.issues));
  assert.match(
    classic.draw(),
    /<text[^>]*font-size="200"[^>]*>RUN STATUS<\/text>/u,
  );
  const curated = exerciseBatch01Paint(request, patches, 150, "figtree-studio");
  assert.equal(curated.report.ok, false);
  assert.partialDeepStrictEqual(curated.report.issues, [
    {
      slotId: "displayCopy.runStatus",
      field: "input.displayCopy.runStatus",
      reason: "word-overflow",
    },
  ]);
  assert.throws(curated.draw, /displayCopy\.runStatus: word-overflow/u);
});

const NARROW_ROLE_WITNESSES = [
  ["dot-matrix", "title", "heading"],
  ["stagger-cards", "title", "heading"],
  ["word-reveal", "title", "words.0.word"],
  ["status-cycle", "footnote", "displayCopy.runStatus"],
  ["line-trace", "title", "heading"],
] as const;

NARROW_ROLE_WITNESSES.forEach(([preset, role, slotId]) => {
  test(`${preset} refuses JetBrains Mono line height 1.3 on ${slotId}`, () => {
    const result = exerciseBatch01Paint(
      { preset },
      [
        createGraphicTextPatch({
          [role]: { family: "jetbrainsMono", lineHeight: 1.3 },
        }),
      ],
      150,
      "figtree-studio",
    );
    assert.equal(result.report.ok, false);
    assert.partialDeepStrictEqual(result.report.issues, [
      {
        slotId,
        field: `input.${slotId}`,
        reason: "line-overlap",
      },
    ]);
    assert.throws(
      result.draw,
      new RegExp(`${slotId.replaceAll(".", "\\.")}: line-overlap`, "u"),
    );
  });
});

const STRICT_INPUT_PRESETS = [
  "dot-matrix",
  "stagger-cards",
  "word-reveal",
  "status-cycle",
  "line-trace",
  "scan-lines",
] as const;

STRICT_INPUT_PRESETS.forEach((preset) => {
  test(`${preset} clones complete defaults and refuses incomplete supplied input`, () => {
    const first = parseStockInput({ preset });
    const second = parseStockInput({ preset });
    assert.deepEqual(first, stockContracts[preset].defaultInput);
    assert.deepEqual(first, second);
    assert.notEqual(first, second);
    const invalid = [null, {}, { ...first, extra: true }];
    invalid.forEach((rawInput) => {
      assert.throws(
        () => {
          return parseStockInput({ preset, rawInput });
        },
        new RegExp(`${preset}:`, "u"),
      );
    });
  });
});
