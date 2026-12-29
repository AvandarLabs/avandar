import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../../../registry/stockContracts";
import { drawStock } from "../../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { PredicatePushdownBoundaryTestState } from "./PredicatePushdownBoundaryTestState";
import type { VideoThemePatch } from "../../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../../contracts/StockContract.types";

const {
  render,
  marks: _marks,
  attribute: _attribute,
  number: _number,
  getVisibleTexts,
} = PredicatePushdownBoundaryTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { registerStockDefaultTextAssertions } from "../../../../../../tests/helpers/registerStockDefaultTextAssertions";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { predicatePushdownBoundaryContract as contract } from "../../PredicatePushdownBoundary.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../PredicatePushdownBoundary.fixtures";
import {
  inputSchema,
  type Input,
} from "../../PredicatePushdownBoundary.schema";
import { assertVisibleTransferAccountingWaitsInput as _assertVisibleTransferAccountingWaitsInput } from "./assertVisibleTransferAccountingWaitsInput";

test("only matching copies cross the boundary while source originals persist", () => {
  const markup = render({ frame: 150 });
  assert.deepEqual(
    _marks({ markup, name: "transfer-row" }).map((mark) => {
      return _attribute({ markup: mark, name: "data-transfer-row" });
    }),
    ["b", "d"],
  );
  assert.equal(_marks({ markup, name: "source-row" }).length, 4);
  const ledger = _marks({ markup, name: "ledger" })[0];
  assert.equal(
    _number({ markup: ledger, name: "data-transferred" }) +
      _number({ markup: ledger, name: "data-excluded" }),
    4,
  );
  const getLefts = (frame: number): number[] => {
    return _marks({ markup: render({ frame }), name: "transfer-row" }).map(
      (mark) => {
        return _number({ markup: mark, name: "data-x" });
      },
    );
  };
  assert.deepEqual(getLefts(87), []);
  const [first] = getLefts(88);
  const [moving] = getLefts(97);
  assert.ok(first < 476 && moving > first && moving < 536);
  assert.deepEqual(getLefts(118), [536, 536]);
  assert.deepEqual(getLefts(150), [536, 536]);
});

test("inclusive equality and extreme thresholds preserve exact membership", () => {
  ([">=", "<="] as const).forEach((operator) => {
    return [-100, 2, 7, 100].forEach((threshold) => {
      const input: Input = {
        ...DEFAULT_INPUT,
        predicate: { operator, threshold },
        showTotals: false,
      };
      const expected = input.rows.filter((row: Input["rows"][number]) => {
        return operator === ">="
          ? row.value >= threshold
          : row.value <= threshold;
      });
      assert.deepEqual(
        _marks({
          markup: render({ frame: 150, input: input }),
          name: "transfer-row",
        }).map((mark) => {
          return _attribute({ markup: mark, name: "data-transfer-row" });
        }),
        expected.map(prop("id")),
      );
      assert.equal(
        _marks({
          markup: render({ frame: 150, input: input }),
          name: "source-row",
        }).length,
        input.rows.length,
      );
    });
  });
});

test("fixtures retain exact input while schemas reject invalid documents", () => {
  fixtures.forEach(({ input }) => {
    return assert.deepEqual(inputSchema.parse(input), input);
  });
  invalidInputs.forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract,
  render,
  excludedTextFields: ["id", "operator"],
  // This helper looks for the words as they are escaped in the markup, and
  // the comparison in the last one is. The layout tests below cover it.
  getVisibleTexts: (options) => {
    return getVisibleTexts(options).slice(0, -1);
  },
  textFrames: [40, 98, 150],
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render,
  excludedTextFields: ["id", "operator"],
  getVisibleTexts,
});

registerStockDefaultTextAssertions({
  contract,
  expectedTextPaths: [
    ["metric", "label"],
    ["metric", "unit"],
    ["metric", "rowUnit"],
    ["labels", "source"],
    ["labels", "destination"],
    ["labels", "condition"],
    ["labels", "retained"],
    ["labels", "transferred"],
    ["copy", "context"],
    ["copy", "source"],
    ["copy", "result"],
  ],
  suppliedInputs: fixtures.map(prop("input")),
});

test("signed decimal rows, maximum labels and hidden totals retain the same transfer", () => {
  const input: Input = {
    ...fixtures[2].input,
    rows: [
      { id: "", value: -0.0000010000000000000002 },
      { id: "界 key", value: 100 },
    ],
    predicate: { operator: "<=", threshold: -0.0000010000000000000002 },
  };
  const before = structuredClone(input);
  assert.deepEqual(inputSchema.parse(input), input);
  const visible = _marks({
    markup: render({ frame: 150, input: input }),
    name: "transfer-row",
  });
  assert.deepEqual(
    visible.map((mark) => {
      return _attribute({ markup: mark, name: "data-transfer-row" });
    }),
    [""],
  );
  assert.deepEqual(
    _marks({
      markup: render({ frame: 150, input: { ...input, showTotals: false } }),
      name: "transfer-row",
    }),
    visible,
  );
  assert.deepEqual(input, before);
  assert.equal(
    _attribute({
      markup: _marks({
        markup: render({ frame: 150, input: input }),
        name: "predicate",
      })[0],
      name: "data-unit",
    }),
    input.metric.unit,
  );
});

test("source condition caption waits until the moving predicate clears its lane", () => {
  assert.ok(
    !render({ frame: 64 }).includes(
      `aria-label="${DEFAULT_INPUT.labels.condition}"`,
    ),
  );
  assert.equal(
    render({ frame: 66 }).split(
      `aria-label="${DEFAULT_INPUT.labels.condition}"`,
    ).length - 1,
    1,
  );
});

test("source originals paint above the copies that come out from under them", () => {
  const markup = render({ frame: 97 });
  assert.ok(markup.includes("data-transfer-row="));
  assert.ok(
    markup.lastIndexOf("data-transfer-row=") <
      markup.indexOf("data-source-row="),
  );
});

test("visible transfer accounting waits for arrival and distinguishes each denominator", () => {
  [
    DEFAULT_INPUT,
    {
      ...DEFAULT_INPUT,
      predicate: { operator: ">=" as const, threshold: -100 },
    },
    {
      ...DEFAULT_INPUT,
      predicate: { operator: ">=" as const, threshold: 100 },
    },
  ].forEach((input) => {
    return _assertVisibleTransferAccountingWaitsInput(input);
  });
});

const REVIEW_PRESET = "predicate-pushdown-boundary";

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

test("paint-measured condition names its editable field on refusal", () => {
  const input = structuredClone(stockContracts[REVIEW_PRESET].defaultInput);
  input.labels.condition = "界";
  const request = { preset: REVIEW_PRESET, schemaVersion: 1, input } as const;
  const { report, source } = _getPaintFitProbe({
    request,
    themeId: "figtree-studio",
    patch: {},
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "labels.condition" &&
        issue.reason === "unsupported-sequence" &&
        issue.fieldPath.join(".") === "input.labels.condition"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return drawStock(request, source, 150);
  }, /labels\.condition: unsupported-sequence$/u);
});
