/**
 * Behavioral, contract, and text-layout coverage for
 * term-limited-revenue-share.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { TermLimitedRevenueShare } from "./TermLimitedRevenueShare";
import { termLimitedRevenueShareContract } from "./TermLimitedRevenueShare.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./TermLimitedRevenueShare.fixtures";
import { inputSchema, type Input } from "./TermLimitedRevenueShare.schema";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

test("distribution amounts and ruler limits identify the controls that supply them", () => {
  const preset = "term-limited-revenue-share";
  const request = { preset, schemaVersion: 1, input: DEFAULT_INPUT } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [preset],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true);
  const layouts = new Map(
    Object.values(report.layouts).map(({ slot }) => {
      return [slot.slotId, slot.fieldPath];
    }),
  );
  assert.deepEqual(layouts.get("periods.0.amounts.1"), [
    "arrangement",
    "rateBasisPoints",
  ]);
  assert.deepEqual(layouts.get("ruler.start"), []);
  assert.deepEqual(layouts.get("ruler.end"), ["periods", 0, "receiptsMinor"]);
  const markup = drawStock(request, source, 150);
  assert.match(markup, /data-text-slot="periods\.0\.amounts\.1"/);
  assert.match(markup, /data-text-slot="ruler\.start"/);
});

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(TermLimitedRevenueShare, {
      frame,
      input,
      accent: "#65d6ad",
      id: "packet22",
    }),
  );
}
const options = {
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: ["id", "arrangementLayout"],
  getVisibleTexts: ({ input }: Readonly<{ input: Input }>) => {
    return [
      ...input.periods.map(prop("label")),
      input.arrangement.label,
      input.arrangement.termBoundaryLabel,
      input.money.unitLabel,
      ...Object.values(input.copy),
    ];
  },
} satisfies Pick<
  PresetAssertions<Input>,
  | "inputSchema"
  | "fixtures"
  | "render"
  | "excludedTextFields"
  | "getVisibleTexts"
>;
registerStockPresetAssertions({
  ...options,
  defaultInput: DEFAULT_INPUT,
  invalidInputs,
  contract: termLimitedRevenueShareContract,
});
registerStockTextLayoutAssertions({
  ...options,
  getVisibleTexts: ({
    input,
    frame,
  }: Readonly<{ input: Input; frame: number }>) => {
    return frame >= 141 ? options.getVisibleTexts({ input: input }) : [];
  },
});

test("independent periods reconcile exactly and preserve one scale in both layouts", () => {
  [DEFAULT_INPUT, fixtures[1].input, fixtures[2].input].forEach((input) => {
    ["side-by-side", "stacked"].forEach((layout) => {
      const markup = _render({
        frame: 150,
        input: {
          ...input,
          arrangementLayout: layout as Input["arrangementLayout"],
        },
      });
      const distribution =
        (input.periods[0].receiptsMinor * input.arrangement.rateBasisPoints) /
        10000;
      const retained =
        input.periods[0].receiptsMinor -
        input.periods[0].operatingOutflowMinor -
        distribution;
      assert.match(
        markup,
        new RegExp(
          `data-period="${input.periods[0].id}" data-distribution="${distribution}" data-retained="${retained}"`,
        ),
      );
      assert.match(
        markup,
        new RegExp(
          `data-period="${input.periods[1].id}" data-distribution="0" data-retained="${retained + distribution}"`,
        ),
      );
      const rectangles = Array.from(
        markup.matchAll(/data-portion="([^"]+)"[^>]*width="([^"]+)"/g),
      );
      assert.equal(rectangles.length, 6);
      [0, 3].forEach((offset) => {
        return assert.ok(
          Math.abs(
            rectangles.slice(offset, offset + 3).reduce((sum, match) => {
              return sum + Number(match[2]);
            }, 0) - 340,
          ) < 1e-9,
        );
      });
    });
  });
});
test("the first strip partitions before the term turns and the second arrives", () => {
  assert.match(
    _render({ frame: 65 }),
    /data-period="period-b"[^>]*data-reveal="0"/,
  );
  assert.match(
    _render({ frame: 95 }),
    /data-outlet="distribution"[^>]*data-closed="true"/,
  );
  const before = SvgAttributes.fromMarker({
    markup: _render({ frame: 66 }),
    marker: "term-turn",
  });
  const during = SvgAttributes.fromMarker({
    markup: _render({ frame: 80 }),
    marker: "term-turn",
  });
  assert.notEqual(before, during);
  assert.doesNotMatch(
    _render({ frame: 150, input: fixtures[3].input }),
    /data-amount=/,
  );
});

test("one basis point remains an exact minor unit with no prior remainder carried", () => {
  const input = {
    ...DEFAULT_INPUT,
    arrangement: { ...DEFAULT_INPUT.arrangement, rateBasisPoints: 1 },
  };
  assert.equal(inputSchema.safeParse(input).success, true);
  assert.match(
    _render({ frame: 150, input: input }),
    /data-period="period-a" data-distribution="1" data-retained="3999"/,
  );
  assert.match(
    _render({ frame: 150, input: input }),
    /data-period="period-b" data-distribution="0" data-retained="4000"/,
  );
  assert.ok(_render({ frame: 150, input: input }).includes(">0.01</text>"));
});

test("maximum labels and extreme arithmetic render in both arrangements", () => {
  ["side-by-side", "stacked"].forEach((arrangementLayout) => {
    [true, false].forEach((showAmounts) => {
      const input = {
        ...fixtures[2].input,
        arrangementLayout: arrangementLayout as Input["arrangementLayout"],
        showAmounts,
      };
      [0, 65, 80, 95, 118, 150].forEach((frame) => {
        return assert.doesNotThrow(() => {
          return _render({ frame: frame, input: input });
        });
      });
    });
  });
});
