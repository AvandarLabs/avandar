import assert from "node:assert/strict";
import test from "node:test";
import { objectValuesMap, prop } from "@avandar/utils";
import { registerStockDefaultTextAssertions } from "../../../../../tests/helpers/registerStockDefaultTextAssertions";
import { registerStockPresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../../registry/stockContracts";
import {
  createGraphicTextPatch,
  drawStock,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  DEFAULT_INPUT,
  FIXTURES,
  invalidInputs,
} from "../SchemaPlanLocalExecution.fixtures";
import { type Input, inputSchema } from "../SchemaPlanLocalExecution.schema";
import { assertActualRawRowsRemainShowRows as _assertActualRawRowsRemainShowRows } from "./assertActualRawRowsRemainShowRows";
import { assertExchangeCardsRetainCompleteInput as _assertExchangeCardsRetainCompleteInput } from "./assertExchangeCardsRetainCompleteInput";
import {
  render,
  options,
  _getTextLineBounds,
  _getCardBounds,
  _assertSeparate,
} from "./SchemaPlanLocalExecutionTestHelpers";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../contracts/StockContract.types";

test("all authored fixtures are accepted and every rejection fixture fails", () => {
  FIXTURES.forEach(({ input }) => {
    return assert.deepEqual(inputSchema.parse(input), input);
  });
  invalidInputs.forEach((input) => {
    return assert.equal(
      inputSchema.safeParse(input).success,
      false,
      JSON.stringify(input),
    );
  });
});

/** The words of the sum beside the rows, as they are painted at the hold. */
function _getSumWords(input: Input) {
  const [, sum] = render({ frame: 150, input }).split("data-local-result=");
  return getWordsFromMarkup(
    `<svg><g data-sum=${sum.split("</g>")[0]}</g></svg>`,
  );
}

test("only supplied schema/question travel while retained rows compute five or ten locally", () => {
  [DEFAULT_INPUT, FIXTURES[3].input].forEach((input, index) => {
    const travelling = render({ frame: 55, input: input }),
      hold = render({ frame: 150, input: input });
    const outbound = travelling.match(
      /<g data-outbound="true"[^>]*>([\s\S]*?)<\/g>/,
    )?.[1];
    assert.ok(outbound);
    assert.ok(outbound.includes(input.request.question));
    assert.doesNotMatch(outbound, /data-local-row=|data-raw-value=/);
    assert.equal((hold.match(/data-local-row=/g) || []).length, 3);
    assert.ok(hold.includes(`data-local-result="${index === 0 ? 5 : 10}"`));
    const [sum] = _getSumWords(input);
    assert.ok(sum.right < 570);
  });
});

registerStockPresetAssertions(options);

registerStockTextLayoutAssertions(options);

registerStockDefaultTextAssertions({
  contract: options.contract,
  suppliedInputs: FIXTURES.map(prop("input")),
  expectedTextPaths: [
    ["columns", "category"],
    ["columns", "measure"],
    ["request", "question"],
    ["request", "planLabel"],
    ["boundaryLabels", "local"],
    ["boundaryLabels", "remote"],
    ["boundaryLabels", "outbound"],
    ["boundaryLabels", "inbound"],
    ["boundaryLabels", "result"],
    ["copy", "context"],
    ["copy", "before"],
    ["copy", "after"],
  ],
});

test("all actual raw rows remain inside the device throughout outbound and inbound travel", () => {
  [true, false].forEach((showRows) => {
    return _assertActualRawRowsRemainShowRows(showRows);
  });
});

test("exact categories including whitespace select only equal rows and hidden rows retain their sum", () => {
  [" N", "N\t", "N\n", "é", "👩‍🔬"].forEach((category) => {
    const input = inputSchema.parse({
      ...DEFAULT_INPUT,
      rows: [
        { id: "a", category, value: 2 },
        { id: "b", category: `${category}x`, value: 7 },
        { id: "c", category, value: 3 },
      ],
      request: {
        ...DEFAULT_INPUT.request,
        selectedCategory: category,
        question: `Sum ${category}?`,
      },
    });
    const shown = render({ frame: 150, input: input }),
      hidden = render({ frame: 150, input: { ...input, showRows: false } });
    assert.match(shown, /data-local-result="5"/);
    assert.match(hidden, /data-local-result="5"/);
    assert.equal((shown.match(/data-row-selected=/g) || []).length, 2);
    assert.match(shown, /data-literal-value=/);
    assert.doesNotMatch(hidden, /data-raw-value=/);
  });
});

test("maximum supplied question and schema words fit their outbound card without narrowing inputs", () => {
  Array.from(
    { length: Math.max(0, Math.floor((25 - 1) / 1) + 1) },
    (_, sampleIndex) => {
      return 1 + sampleIndex * 1;
    },
  ).forEach((wordLength) => {
    const words = `${"界".repeat(wordLength)} `.repeat(60);
    const input = inputSchema.parse({
      ...FIXTURES[2].input,
      columns: { category: words.slice(0, 20), measure: "V".repeat(20) },
      rows: [
        { id: "a", category: "界", value: 2 },
        { id: "b", category: "other", value: 3 },
      ],
      request: {
        selectedCategory: "界",
        question: words.slice(0, 52),
        planLabel: words.slice(0, 38),
      },
    });
    [30, 55, 90, 150].forEach((frame) => {
      return assert.doesNotThrow(() => {
        return render({ frame: frame, input: input });
      });
    });
  });
});

test("the complete returning plan avoids every retained header line throughout transit and hold", () => {
  FIXTURES.forEach(({ input }) => {
    Array.from(
      { length: Math.max(0, Math.floor((167 - 68) / 1) + 1) },
      (_, sampleIndex) => {
        return 68 + sampleIndex * 1;
      },
    ).forEach((frame) => {
      const markup = render({ frame: frame, input: input });
      const card = _getCardBounds({ markup, kind: "inbound" });
      const tableStart = markup.indexOf('data-local-table="true"');
      const firstRow = markup.indexOf("data-local-row=", tableStart);
      const headers = _getTextLineBounds({
        markup: markup.slice(tableStart, firstRow),
      });
      assert.ok(headers.length >= 2);
      headers.forEach((header) => {
        return _assertSeparate({
          first: card,
          second: header,
          context: `frame ${frame}: plan/header`,
        });
      });
    });
  });
});

test("exchange cards retain complete wrapped text and avoid other cards, captions and raw rows", () => {
  const stress = Array.from({ length: 20 }, (_, index) => {
    const words = `${"界".repeat(index + 1)} `.repeat(40);
    return inputSchema.parse({
      ...FIXTURES[2].input,
      columns: { category: words.slice(0, 20), measure: "V".repeat(20) },
      request: { ...FIXTURES[2].input.request, planLabel: words.slice(0, 38) },
      boundaryLabels: objectValuesMap(DEFAULT_INPUT.boundaryLabels, () => {
        return words.slice(0, 30);
      }),
    });
  });
  [...FIXTURES.map(prop("input")), ...stress].forEach((input) => {
    return _assertExchangeCardsRetainCompleteInput(input);
  });
});

const REVIEW_PRESET = "schema-plan-local-execution";

function _getPaintFitProbe({
  request,
  themeId,
  patch,
}: Readonly<{
  request: StockRequest;
  themeId: string;
  patch: VideoThemePatch;
}>) {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
  const overrideIds = [request.preset];
  return {
    report: getStockRequestTextFitReport({ request, theme, overrideIds }),
    source: VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds }),
  };
}

test("paint-measured local results fit within the device panel", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  const category = "W".repeat(16);
  input.rows[0].category = category;
  input.request.selectedCategory = category;
  input.request.question = category;
  input.showRows = false;
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: createGraphicTextPatch({
      data: { letterSpacing: 1.25 },
    }),
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "result.category" &&
        issue.fieldPath.join(".") === "input.request.selectedCategory" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return drawStock(request, source, 150);
  }, /result\.category.*request\.selectedCategory/u);
});

test("paint-measured local and outbound column labels retain both layouts", () => {
  const request = { preset: REVIEW_PRESET, schemaVersion: 1 } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: {},
  });
  assert.equal(report.ok, true);
  const atHold = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [150],
  });
  const markup = drawStock(request, source, 150);
  (["category", "measure"] as const).forEach((column) => {
    const local = atHold.layouts["columns." + column]?.slot;
    const outbound = atHold.layouts["outbound.columns." + column]?.slot;
    assert.deepEqual(local?.fieldPath, ["columns", column]);
    assert.deepEqual(outbound?.fieldPath, ["columns", column]);
    assert.equal(local?.y, 312);
    assert.equal(outbound?.y, 460);
    assert.match(
      markup,
      new RegExp('data-text-slot="columns\\.' + column + '"', "u"),
    );
    assert.match(
      markup,
      new RegExp('data-text-slot="outbound\\.columns\\.' + column + '"', "u"),
    );
  });
});
