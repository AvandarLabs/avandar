import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { SvgPaintAssertions } from "../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  createGraphicTextPatch,
  drawStock,
} from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { ExceptionDetour } from "./ExceptionDetour";
import { exceptionDetourContract as contract } from "./ExceptionDetour.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./ExceptionDetour.fixtures";
import { inputSchema } from "./ExceptionDetour.schema";
import type { SvgPaintEnvelope } from "../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import type { Input } from "./ExceptionDetour.schema";

function _assertHiddenStandardReference(): void {
  assert.doesNotMatch(
    _render({
      frame: 150,
      input: { ...DEFAULT_INPUT, showStandardReference: false },
    }),
    /data-standard-reference=/,
  );
}

function _assertHeldCaseVerticalPosition(
  held: ReturnType<typeof _render>,
): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: held,
        marker: "moving-case",
      }),
      name: "cy",
    }),
    420,
  );
}

function _assertHeldCaseHorizontalPosition(
  held: ReturnType<typeof _render>,
): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: held,
        marker: "moving-case",
      }),
      name: "cx",
    }),
    // Its radius and the border's outer half short of the card at x 690.
    681.5,
  );
}

function _assertEarlyCaseVerticalPosition(
  early: ReturnType<typeof _render>,
): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: early,
        marker: "moving-case",
      }),
      name: "cy",
    }),
    300,
  );
}

function _assertEarlyCaseHorizontalPosition(
  early: ReturnType<typeof _render>,
): void {
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: early,
        marker: "moving-case",
      }),
      name: "cx",
    }),
    420,
  );
}

/**
 * The shape a marker names: the marked element itself, or the sketch-aware
 * shape inside a marked group.
 */
function _markedShape({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string {
  const wrapped = markup.match(
    new RegExp(
      `<g [^>]*data-${marker}="[^"]*"[^>]*><(?:line|path|circle|rect|ellipse)\\b[^>]*>`,
    ),
  );
  return wrapped ? wrapped[0] : SvgAttributes.fromMarker({ markup, marker });
}

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(ExceptionDetour, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}
registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "detourSide"],
});

test("the exceptional case leaves an intact standard route and mirrors without swapping outcomes", () => {
  const early = _render({ frame: 52 });
  const held = _render({ frame: 150 });
  const above = _render({
    frame: 150,
    input: { ...DEFAULT_INPUT, detourSide: "above" },
  });
  const standard = _markedShape({
    markup: held,
    marker: "standard-route",
  });
  assert.match(standard, /d="M100 300 H880"/);
  assert.equal(
    _markedShape({ markup: above, marker: "standard-route" }),
    standard,
  );
  _assertEarlyCaseHorizontalPosition(early);
  _assertEarlyCaseVerticalPosition(early);
  _assertHeldCaseHorizontalPosition(held);
  _assertHeldCaseVerticalPosition(held);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: _markedShape({
        markup: above,
        marker: "moving-case",
      }),
      name: "cy",
    }),
    180,
  );
  [held, above].forEach((markup) => {
    assert.match(markup, /data-standard-outcome="true"/);
    assert.ok(markup.includes(DEFAULT_INPUT.rule.outcome));
    assert.ok(markup.includes(DEFAULT_INPUT.exception.outcome));
  });
  assert.match(held, /data-standard-reference=/);
  _assertHiddenStandardReference();
  assert.doesNotMatch(held, /data-resolved-bracket/);
  assert.notEqual(early, held);
});

test("the standard outcome stays on the side opposite either detour", () => {
  ["above", "below"].forEach((detourSide) => {
    const markup = _render({
      frame: 150,
      input: {
        ...fixtures[2].input,
        detourSide: detourSide as Input["detourSide"],
      },
    });
    const label = markup.match(
      /data-standard-outcome="true"><text([^>]*)>(.*?)<\/text>/,
    );
    assert.ok(label);
    const y = SvgAttributes.getNumberFromMarkup({
      attributes: label[1],
      name: "y",
    });
    const size = SvgAttributes.getNumberFromMarkup({
      attributes: label[1],
      name: "font-size",
    });
    const numLabelLines = (label[2].match(/<tspan/g) ?? []).length;
    assert.ok(
      detourSide === "above"
        ? y - size > 300
        : y + (numLabelLines - 1) * size * 1.3 + 4 < 300,
    );
  });
});

function _assertNoRouteErasure({
  paint,
  routeY,
}: Readonly<{ paint: readonly SvgPaintEnvelope[]; routeY: number }>): void {
  const overlapsRoute = paint.some((item) => {
    return (
      item.kind === "rect" &&
      item.left < 670 &&
      item.right > 420 &&
      item.top < Math.max(300, routeY) &&
      item.bottom > Math.min(300, routeY)
    );
  });
  assert.equal(
    overlapsRoute,
    false,
    "Labels do not erase the continuous route",
  );
}

test("the complete exception-route label clears the uninterrupted detour curve on either side", () => {
  [
    contract.defaultInput,
    contract.fixtures.find(propEq("id", "dense"))!.input,
  ].forEach((source) => {
    (["above", "below"] as const).forEach((detourSide) => {
      const input = { ...source, detourSide };
      const markup = _render({ frame: 150, input });
      const route = _markedShape({ markup, marker: "exception-route" });
      // The whole branch, from the junction to the card's edge.
      const curve = route.match(
        /d="M420 300 C[\d.]+ [\d.]+ 551.5 ([\d.]+) 681.5 \1"/u,
      );
      assert.ok(curve);
      assert.match(route, /fill="none"/u);
      assert.doesNotMatch(route, /stroke-dash/u);
      const routeY = Number(curve[1]);
      assert.ok(detourSide === "above" ? routeY < 300 : routeY > 300);
      const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
        markup.replace(' viewBox="0 0 960 600"', ""),
      );
      const labelLines = paint.filter((item) => {
        // The usual route's label may read the same, on the other side.
        return (
          item.kind === "text" &&
          item.ariaLabel === input.pathLabels.exception &&
          item.top > 300 === (detourSide === "below")
        );
      });
      assert.ok(labelLines.length > 0);
      labelLines.forEach((line) => {
        return assert.ok(
          // The curve starts at x 420 and stays right of it, and the usual
          // route runs at y 300.
          line.right < 420 - 2 &&
            (detourSide === "below"
              ? line.top > 300 + 2
              : line.bottom < 300 - 2),
          "The complete route label clears the curve's full extent",
        );
      });
      _assertNoRouteErasure({ paint, routeY });
    });
  });
});

test("Exception Detour keeps Classic dense outcome wrapping under a line-height override", () => {
  const input = fixtures.find(propEq("id", "dense"))!.input;
  const request = { preset: "exception-detour" as const, input };
  const patch = createGraphicTextPatch({ data: { lineHeight: 3 } });
  const classic = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [patch],
  });
  assert.equal(
    getStockRequestTextFitReport({ request, theme: classic }).ok,
    true,
  );
  assert.match(
    drawStock(
      request,
      VideoThemeSnapshots.toSource({ snapshot: classic, overrideIds: [] }),
      150,
    ),
    /data-exception-outcome=/u,
  );
});

test("Exception Detour rejects a curated outcome that crosses its card", () => {
  const request = {
    preset: "exception-detour" as const,
    input: {
      ...DEFAULT_INPUT,
      exception: { ...DEFAULT_INPUT.exception, outcome: "W".repeat(24) },
    },
  };
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [createGraphicTextPatch({ data: { lineHeight: 5 } })],
  });
  const report = getStockRequestTextFitReport({ request, theme });
  assert.deepEqual(
    report.issues.find(({ slotId, reason }) => {
      return slotId === "exception.outcome" && reason === "height-overflow";
    })?.fieldPath,
    ["input", "exception", "outcome"],
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  assert.throws(() => {
    return drawStock(request, source, 150);
  }, /exception\.outcome: height-overflow/u);
});
