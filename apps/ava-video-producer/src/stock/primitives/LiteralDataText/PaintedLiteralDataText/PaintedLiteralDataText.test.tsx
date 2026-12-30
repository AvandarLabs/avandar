import assert from "node:assert/strict";
import test from "node:test";
import {
  TokenUsage,
  VideoTokenUsageContext,
} from "../../../../videoTheme/TokenUsage/TokenUsage";
import { renderUnderCollector } from "../../../textFit/__tests__/textFitTestHelpers";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLiteralDataTextSlot } from "../getLiteralDataTextSlot";
import { LiteralDataText } from "../LiteralDataText";
import { PaintedLiteralDataText } from "./PaintedLiteralDataText";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof PaintedLiteralDataText>, "fitted"> & {
  x: number;
  y: number;
  value?: string;
  /** Paints through LiteralDataText, which measures the value itself. */
  isReference?: boolean;
};

const THEME_IDS = ["classic", "figtree-studio"] as const;

/** Measures the value at x and y, then paints it the way a preset does. */
function MeasuredValue({
  x,
  y,
  value = " order 12\tpaid ",
  isReference = false,
  ...painted
}: Readonly<Props>): ReactNode {
  const slot = getLiteralDataTextSlot({
    theme: GraphicThemeHooks.useGraphicTheme(),
    item: "sample",
    slotId: "value",
    fieldPath: ["value"],
    text: value,
    x,
    y,
    width: 300,
  });
  if (isReference) {
    const { color } = painted;
    return <LiteralDataText {...{ value, x, y, color }} slotContext={slot} />;
  }
  const fitted = measureSlotForPaint({ collector: undefined, slot });
  return <PaintedLiteralDataText fitted={fitted} {...painted} />;
}

THEME_IDS.forEach((themeId) => {
  const draw = (children: ReactNode): string => {
    return renderUnderCollector({ themeId, children });
  };

  test(`a measured value paints what LiteralDataText paints under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredValue x={300} y={60} />),
      draw(<MeasuredValue isReference x={300} y={60} />),
    );
  });

  test(`a local position replaces the measured one under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredValue x={300} y={60} position={{ x: 80, y: 90 }} />),
      draw(<MeasuredValue isReference x={80} y={90} />),
    );
  });

  test(`an undefined axis keeps the measured one under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredValue x={300} y={60} position={{ x: undefined }} />),
      draw(<MeasuredValue isReference x={300} y={60} />),
    );
    assert.equal(
      draw(<MeasuredValue x={300} y={60} position={{ y: undefined }} />),
      draw(<MeasuredValue isReference x={300} y={60} />),
    );
  });

  test(`a given colour replaces the role's under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredValue x={300} y={60} color="#00ff00" />),
      draw(<MeasuredValue isReference x={300} y={60} color="#00ff00" />),
    );
  });

  test(`a value that failed to measure paints nothing under ${themeId}`, () => {
    assert.equal(
      draw(<PaintedLiteralDataText fitted={undefined} />),
      draw(null),
    );
  });
});

test("Classic text without whitespace does not report the highlight colour", () => {
  const usage = TokenUsage.makeCollector();
  renderUnderCollector({
    themeId: "classic",
    children: (
      <VideoTokenUsageContext.Provider value={usage.report}>
        <MeasuredValue value="paid" x={300} y={60} />
      </VideoTokenUsageContext.Provider>
    ),
  });
  assert.ok(usage.getPaths().includes("text.graphic.data"));
  assert.ok(!usage.getPaths().includes("color.highlight"));
});
