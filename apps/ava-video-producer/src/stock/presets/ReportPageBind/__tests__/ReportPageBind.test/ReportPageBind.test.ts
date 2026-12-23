import { ReportPageBindTestState } from "./ReportPageBindTestState";

const { render: _render } = ReportPageBindTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { reportPageBindContract as contract } from "../../ReportPageBind.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../ReportPageBind.fixtures";
import { inputSchema, type Input } from "../../ReportPageBind.schema";
import { assertEverySectionRetainsItsInput as _assertEverySectionRetainsItsInput } from "./assertEverySectionRetainsItsInput";

registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "finalView"],
});

test("every section retains its order and page identity in both final arrangements", () => {
  fixtures.forEach(({ input }) => {
    return _assertEverySectionRetainsItsInput(input);
  });
});

test("the title strip joins the first page's actual paper boundary", () => {
  fixtures.forEach(({ input }) => {
    ["stack", "spread"].forEach((finalView) => {
      const chosen = { ...input, finalView: finalView as Input["finalView"] };
      // The first page is docked while the last one is still on its way.
      [66, 73, 91, 120, 150].forEach((frame) => {
        const markup = _render({ frame, input: chosen });
        const page = SvgAttributes.fromMarker({ markup, marker: "page" }).match(
          /translate\(([^ ]*) ([^)]*)\)/,
        )!;
        const header = SvgAttributes.fromMarker({
          markup,
          marker: "header-paper",
        });
        const getEdge = (name: string): number => {
          return SvgAttributes.getNumberFromMarkup({
            attributes: header,
            name,
          });
        };
        assert.equal(getEdge("x") + 16, Number(page[1]));
        assert.equal(getEdge("y") + getEdge("height"), Number(page[2]) - 8);
      });
    });
  });
});

test("the described beats are the steps the report takes", () => {
  assert.deepEqual(
    contract.metadata.motionBeats.map(({ startFrame, endFrame }) => {
      return [startFrame, endFrame];
    }),
    [
      [12, 21],
      [22, 42],
      [43, 80],
      [81, 90],
      [91, 132],
      [132, 167],
    ],
  );
});
