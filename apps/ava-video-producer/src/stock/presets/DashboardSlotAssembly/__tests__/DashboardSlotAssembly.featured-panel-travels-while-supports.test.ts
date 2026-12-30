import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fixtures } from "../DashboardSlotAssembly.fixtures";
import { _render, _getRectFromPanel } from "./DashboardSlotAssemblyTestHelpers";

function _makeDockingInputsFromContract(
  correctionContract: typeof import("../DashboardSlotAssembly.contract").dashboardSlotAssemblyContract,
): Array<(typeof fixtures)[number]["input"]> {
  return Array.from(
    [
      correctionContract.defaultInput,
      correctionContract.fixtures.find(propEq("id", "dense"))!.input,
    ].flatMap((candidateInput) => {
      return (["feature-left", "feature-top"] as const).flatMap((layout) => {
        return candidateInput.widgets.map((widget) => {
          return {
            ...candidateInput,
            layout,
            featuredWidgetId: widget.id,
          };
        });
      });
    }),
  );
}

test("only the featured panel expands before each support's contact sequence", () => {
  const input = fixtures[2].input;
  const at = ({ id, frame }: Readonly<{ id: string; frame: number }>) => {
    return _getRectFromPanel({ markup: _render({ frame, input }), id });
  };
  const featured = [43, 44, 58, 72, 117].map((frame) => {
    return at({ id: "widget 3", frame });
  });
  assert.deepEqual(featured[0], featured[1]);
  assert.ok(
    featured[2].height > featured[1].height &&
      featured[2].height < featured[3].height,
  );
  assert.deepEqual(featured[3], featured[4]);
  [73, 82, 91].forEach((start, index) => {
    const id = `widget ${index}`;
    assert.deepEqual(at({ id, frame: 12 }), at({ id, frame: start }));
    assert.ok(
      at({ id, frame: start + 1 }).height > at({ id, frame: start }).height,
    );
    assert.ok(
      at({ id, frame: start + 19 }).height <
        at({ id, frame: start + 20 }).height,
    );
    assert.deepEqual(at({ id, frame: start + 20 }), at({ id, frame: 117 }));
  });
});

test("all supplied widget text remains clear during staged final docking", async () => {
  const { dashboardSlotAssemblyContract: correctionContract } =
    await import("../DashboardSlotAssembly.contract");
  const { DashboardSlotAssembly: Component } =
    await import("../DashboardSlotAssembly");
  const { SvgPaintAssertions } =
    await import("../../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions");
  _makeDockingInputsFromContract(correctionContract).forEach((source) => {
    const input = { ...source };
    const markup = renderToStaticMarkup(
      createElement(Component, {
        input,
        frame: 150,
        accent: "#9fefca",
        id: "correction",
      }),
    );

    [64, 72, 80, 88, 90, 100, 112, 150].forEach((frame) => {
      const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
        renderToStaticMarkup(
          createElement(Component, {
            input,
            frame,
            accent: "#9fefca",
            id: "correction",
          }),
        ),
      );
      SvgPaintAssertions.assertPaintClearance({
        texts: paint.filter((item) => {
          return item.kind === "text" && item.opacity === 1;
        }),
        rectangles: paint.filter((item) => {
          return (
            item.kind === "rect" &&
            item.fill !== "none" &&
            item.opacity * item.fillOpacity === 1
          );
        }),
      });
    });
  });
});
