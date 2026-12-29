import assert from "node:assert/strict";
import test from "node:test";
import { renderUnderCollector } from "../../textFit/__tests__/textFitTestHelpers";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PaintedSvgText } from "./PaintedSvgText";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof PaintedSvgText>, "fitted" | "children">;

const AUTHORED_TEXT = (
  <text x={100} y={80} fontSize={20} fill="#123456" data-native="total">
    1,240
  </text>
);

/** Measures a total at 100, 80, then paints it the way a preset does. */
function MeasuredTotal(painted: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const slot = getSingleLineSlotFromHint({
    item: "sample",
    tokenPath: "text.graphic.value",
    role,
    text: "1,240",
    fontSize: 20,
    x: 100,
    y: 80,
    anchor: "start",
    hint: { slotId: "total", fieldPath: ["total"] },
  });
  const fitted = measureSlotForPaint({ collector: undefined, slot });
  return (
    <PaintedSvgText fitted={fitted} {...painted}>
      {AUTHORED_TEXT}
    </PaintedSvgText>
  );
}

function _draw({
  children,
  themeId = "figtree-studio",
}: Readonly<{ children: ReactNode; themeId?: string }>): string {
  return renderUnderCollector({ themeId, children });
}

test("Classic paints the authored element and ignores the other props", () => {
  assert.equal(
    _draw({
      children: (
        <MeasuredTotal fill="#00ff00" opacity={0.4} position={{ x: 5 }} />
      ),
      themeId: "classic",
    }),
    _draw({ children: AUTHORED_TEXT, themeId: "classic" }),
  );
});

test("a curated role paints the measured text under its slot id", () => {
  const markup = _draw({ children: <MeasuredTotal /> });
  assert.match(markup, /<text[^>]+data-text-slot="total"/u);
  assert.match(markup, /<tspan[^>]+x="100"[^>]+y="80"/u);
  assert.doesNotMatch(markup, /data-native/u);
  assert.doesNotMatch(markup, /#123456/u);
  assert.equal(markup.replace(/<[^>]*>/gu, ""), "1,240");
});

test("a local position replaces only the coordinates it names", () => {
  const markup = _draw({ children: <MeasuredTotal position={{ x: 5 }} /> });
  assert.match(markup, /<tspan[^>]+x="5"[^>]+y="80"/u);
});

test("an undefined axis keeps the measured one", () => {
  const markup = _draw({
    children: <MeasuredTotal position={{ x: undefined }} />,
  });
  assert.match(markup, /<tspan[^>]+x="100"[^>]+y="80"/u);
  const other = _draw({
    children: <MeasuredTotal position={{ y: undefined, x: 5 }} />,
  });
  assert.match(other, /<tspan[^>]+x="5"[^>]+y="80"/u);
});

test("presentation props reach the curated text element", () => {
  const markup = _draw({
    children: (
      <MeasuredTotal
        fill="#00ff00"
        opacity={0.4}
        ariaLabel="Total visits"
        xmlSpace="preserve"
        dataAttributes={{ "data-total": 1240 }}
      />
    ),
  });
  const [element = ""] = markup.match(/<text[^>]+>/u) ?? [];
  assert.match(element, /fill="#00ff00"/u);
  assert.match(element, /opacity="0.4"/u);
  assert.match(element, /aria-label="Total visits"/u);
  assert.match(element, /xml:space="preserve"/u);
  assert.match(element, /data-total="1240"/u);
});

["classic", "figtree-studio"].forEach((themeId) => {
  test(`text that failed to measure paints nothing under ${themeId}`, () => {
    assert.equal(
      _draw({
        children: (
          <PaintedSvgText fitted={undefined}>{AUTHORED_TEXT}</PaintedSvgText>
        ),
        themeId,
      }),
      _draw({ children: null, themeId }),
    );
  });
});
